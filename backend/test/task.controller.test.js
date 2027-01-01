const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const Task = require('../models/task.model');
const taskController = require('../controllers/task.controller');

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

test('task API rejects unbounded requests and only reorders a complete owned list', async (t) => {
    const originalFind = Task.find;
    const originalAggregate = Task.aggregate;
    const originalBulkWrite = Task.bulkWrite;
    const originalCountDocuments = Task.countDocuments;
    t.after(() => {
        Task.find = originalFind;
        Task.aggregate = originalAggregate;
        Task.bulkWrite = originalBulkWrite;
        Task.countDocuments = originalCountDocuments;
    });

    await t.test('rejects an unlimited task-list request before querying the database', async () => {
        let queried = false;
        Task.countDocuments = async () => {
            queried = true;
            return 0;
        };
        const response = createResponse();
        await taskController.getTasks({ query: { limit: '0' }, userId: 'user-id' }, response);
        assert.equal(response.statusCode, 400);
        assert.equal(queried, false);
    });

    await t.test('casts the authenticated user id in aggregation-based sorts', async () => {
        const userId = new mongoose.Types.ObjectId();
        Task.countDocuments = async () => 1;
        let pipeline;
        Task.aggregate = async (value) => {
            pipeline = value;
            return [];
        };

        const response = createResponse();
        await taskController.getTasks({
            query: { sort: 'priority' },
            userId: userId.toString(),
        }, response);

        assert.equal(response.statusCode, 200);
        assert.ok(pipeline[0].$match.user instanceof mongoose.Types.ObjectId);
        assert.equal(pipeline[0].$match.user.toString(), userId.toString());
    });

    await t.test('rejects malformed subtask updates as client errors', async () => {
        const response = createResponse();
        await taskController.updateTask({
            params: { id: new mongoose.Types.ObjectId().toString() },
            body: { subtasks: [{ title: null, completed: 'false' }] },
            userId: 'user-id',
        }, response);
        assert.equal(response.statusCode, 400);
    });

    await t.test('rejects partial reorder payloads rather than silently losing order', async () => {
        const storedId = new mongoose.Types.ObjectId();
        Task.find = () => ({
            select() {
                return this;
            },
            async lean() {
                return [{ _id: storedId }];
            },
        });
        let wrote = false;
        Task.bulkWrite = async () => {
            wrote = true;
        };

        const response = createResponse();
        await taskController.reorderTasks({
            userId: 'user-id',
            body: {
                status: 'pending',
                tasks: [{ id: new mongoose.Types.ObjectId().toString(), order: 0 }],
            },
        }, response);
        assert.equal(response.statusCode, 409);
        assert.equal(wrote, false);
    });

    await t.test('writes a complete reorder only for tasks in the authenticated user scope', async () => {
        const firstId = new mongoose.Types.ObjectId();
        const secondId = new mongoose.Types.ObjectId();
        Task.find = () => ({
            select() {
                return this;
            },
            async lean() {
                return [{ _id: firstId }, { _id: secondId }];
            },
        });
        let operations;
        Task.bulkWrite = async (value) => {
            operations = value;
        };

        const response = createResponse();
        await taskController.reorderTasks({
            userId: 'user-id',
            body: {
                status: 'completed',
                tasks: [
                    { id: secondId.toString(), order: 0 },
                    { id: firstId.toString(), order: 1 },
                ],
            },
        }, response);

        assert.equal(response.statusCode, 200);
        assert.equal(operations.length, 2);
        assert.equal(operations[0].updateOne.filter.user, 'user-id');
        assert.equal(operations[0].updateOne.filter.status, 'completed');
        assert.equal(operations[0].updateOne.update.$set.order, 0);
    });
});
