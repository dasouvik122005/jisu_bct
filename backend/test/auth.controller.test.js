const assert = require('node:assert/strict');
const test = require('node:test');
const crypto = require('node:crypto');
const User = require('../models/user.model');
const authController = require('../controllers/auth.controller');

const createResponse = () => ({
    statusCode: 200,
    body: undefined,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    },
});

test('password recovery does not disclose account existence and consumes reset tokens atomically', async (t) => {
    const originalFindOne = User.findOne;
    const originalFindOneAndUpdate = User.findOneAndUpdate;
    const originalEnvironment = {
        NODE_ENV: process.env.NODE_ENV,
        FRONTEND_URL: process.env.FRONTEND_URL,
        SMTP_HOST: process.env.SMTP_HOST,
        SMTP_USER: process.env.SMTP_USER,
        SMTP_PASS: process.env.SMTP_PASS,
    };
    t.after(() => {
        User.findOne = originalFindOne;
        User.findOneAndUpdate = originalFindOneAndUpdate;
        for (const [key, value] of Object.entries(originalEnvironment)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    });

    await t.test('returns the same public response when no account is found', async () => {
        process.env.NODE_ENV = 'production';
        process.env.FRONTEND_URL = 'https://app.example.com';
        process.env.SMTP_HOST = 'smtp.example.com';
        process.env.SMTP_USER = 'mailer';
        process.env.SMTP_PASS = 'test-password';
        User.findOne = async () => null;

        const response = createResponse();
        await authController.forgotPassword({ body: { email: 'person@example.com' } }, response);

        assert.equal(response.statusCode, 200);
        assert.equal(
            response.body.message,
            'If an account with that email exists, a password reset link has been sent.'
        );
        assert.equal('devMode' in response.body, false);
    });

    await t.test('updates the password and consumes a reset token in one atomic operation', async () => {
        let capturedFilter;
        let capturedUpdate;
        User.findOneAndUpdate = async (filter, update) => {
            capturedFilter = filter;
            capturedUpdate = update;
            return { _id: 'user-id' };
        };

        const response = createResponse();
        await authController.resetPassword({
            body: { token: 'single-use-token', password: 'valid-password-123' },
        }, response);

        assert.equal(response.statusCode, 200);
        assert.equal(
            capturedFilter.resetPasswordToken,
            crypto.createHash('sha256').update('single-use-token').digest('hex')
        );
        assert.ok(capturedFilter.resetPasswordExpires.$gt instanceof Date);
        assert.equal(capturedUpdate.$set.resetPasswordToken, null);
        assert.equal(capturedUpdate.$set.resetPasswordExpires, null);
        assert.notEqual(capturedUpdate.$set.password, 'valid-password-123');
    });
});
