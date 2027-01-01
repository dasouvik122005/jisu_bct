const assert = require('node:assert/strict');
const test = require('node:test');
const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const { protect } = require('../middleware/auth.middleware');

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

test('protected routes reject deleted users and tokens issued before password changes', async (t) => {
    const originalFindById = User.findById;
    const originalJwtSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'test-jwt-secret-with-at-least-32-characters';
    t.after(() => {
        User.findById = originalFindById;
        if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalJwtSecret;
    });

    const invoke = async (passwordVersion, user) => {
        User.findById = () => ({
            select: async () => user,
        });
        const response = createResponse();
        let nextCalled = false;
        await protect({
            headers: {
                authorization: `Bearer ${jwt.sign(
                    { userId: '507f1f77bcf86cd799439011', passwordVersion },
                    process.env.JWT_SECRET,
                    { expiresIn: '1h' }
                )}`,
            },
        }, response, () => {
            nextCalled = true;
        });
        return { response, nextCalled };
    };

    await t.test('rejects tokens for accounts that no longer exist', async () => {
        const { response, nextCalled } = await invoke(0, null);
        assert.equal(response.statusCode, 401);
        assert.equal(nextCalled, false);
    });

    await t.test('rejects tokens issued before a password reset', async () => {
        const user = { passwordChangedAt: new Date(1000) };
        const { response, nextCalled } = await invoke(0, user);
        assert.equal(response.statusCode, 401);
        assert.equal(nextCalled, false);
    });

    await t.test('allows a token matching the current password version', async () => {
        const user = { passwordChangedAt: new Date(1000) };
        const { response, nextCalled } = await invoke(1000, user);
        assert.equal(response.statusCode, 200);
        assert.equal(nextCalled, true);
    });
});
