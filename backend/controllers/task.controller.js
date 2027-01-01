const Task = require('../models/task.model');
const mongoose = require('mongoose');

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;
const MAX_PAGE = 10000;
const MAX_REORDER_ITEMS = 1000;
const TASK_STATUSES = ['pending', 'in-progress', 'completed'];
const TASK_PRIORITIES = ['low', 'medium', 'high'];

const parsePositiveInteger = (value) =>
    typeof value === 'string' && /^\d+$/.test(value) && Number.isSafeInteger(Number(value))
        ? Number(value)
        : null;

const getTaskFilter = (userId, status, search) => {
    const filter = { user: userId };
    if (status === 'completed') {
        filter.status = 'completed';
    } else if (status === 'pending') {
        filter.status = { $ne: 'completed' };
    }

    if (search) {
        const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const match = new RegExp(escapedSearch, 'i');
        filter.$or = [
            { title: match },
            { description: match },
            { category: match },
        ];
    }
    return filter;
};

const getTasks = async (req, res) => {
    try {
        const page = req.query.page === undefined ? 1 : parsePositiveInteger(req.query.page);
        const limit = req.query.limit === undefined
            ? DEFAULT_PAGE_SIZE
            : parsePositiveInteger(req.query.limit);
        const status = req.query.status === undefined ? 'all' : req.query.status;
        const sort = req.query.sort === undefined ? 'manual' : req.query.sort;
        const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

        if (!page || page > MAX_PAGE || !limit || limit > MAX_PAGE_SIZE) {
            return res.status(400).json({ message: 'Invalid page or page size' });
        }
        if (!['all', 'pending', 'completed'].includes(status)) {
            return res.status(400).json({ message: 'Invalid task status filter' });
        }
        if (!['manual', 'createdAt', 'dueDate', 'priority'].includes(sort)) {
            return res.status(400).json({ message: 'Invalid task sort order' });
        }
        if (search.length > 100) {
            return res.status(400).json({ message: 'Search query is too long' });
        }

        const userFilter = { user: req.userId };
        const resultFilter = getTaskFilter(req.userId, status, search);
        const skip = (page - 1) * limit;
        const [total, totalCompleted, filteredTotal] = await Promise.all([
            Task.countDocuments(userFilter),
            Task.countDocuments({ ...userFilter, status: 'completed' }),
            Task.countDocuments(resultFilter),
        ]);

        let tasks;
        if (sort === 'priority' || sort === 'dueDate') {
            const rankField = sort === 'priority' ? 'priorityRank' : 'dueDateRank';
            const rankExpression = sort === 'priority'
                ? {
                    $switch: {
                        branches: [
                            { case: { $eq: ['$priority', 'high'] }, then: 3 },
                            { case: { $eq: ['$priority', 'medium'] }, then: 2 },
                            { case: { $eq: ['$priority', 'low'] }, then: 1 },
                        ],
                        default: 0,
                    },
                }
                : { $cond: [{ $ifNull: ['$dueDate', false] }, 0, 1] };
            const sortOrder = sort === 'priority'
                ? { [rankField]: -1, createdAt: -1, _id: 1 }
                : { [rankField]: 1, dueDate: 1, createdAt: -1, _id: 1 };
            tasks = await Task.aggregate([
                {
                    $match: {
                        ...resultFilter,
                        user: new mongoose.Types.ObjectId(req.userId),
                    },
                },
                { $addFields: { [rankField]: rankExpression } },
                { $sort: sortOrder },
                { $skip: skip },
                { $limit: limit },
                { $project: { [rankField]: 0 } },
            ]);
        } else {
            const sortOrder = sort === 'createdAt'
                ? { createdAt: -1, _id: 1 }
                : { order: 1, createdAt: -1, _id: 1 };
            tasks = await Task.find(resultFilter)
                .sort(sortOrder)
                .skip(skip)
                .limit(limit)
                .lean();
        }

        return res.status(200).json({
            tasks,
            total,
            totalCompleted,
            filteredTotal,
            page,
            pages: Math.max(1, Math.ceil(filteredTotal / limit)),
        });
    } catch (error) {
        console.error('Failed to retrieve tasks', { name: error?.name, code: error?.code });
        return res.status(500).json({ message: 'Server error' });
    }
};

const createTask = async (req, res) => {
    try {
        if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
            return res.status(400).json({ message: 'Invalid task payload' });
        }
        const { title, description, priority, category, dueDate } = req.body;
        if (typeof title !== 'string' || !title.trim() || title.trim().length > 200) {
            return res.status(400).json({ message: 'Please add a valid title' });
        }
        if (description !== undefined && (typeof description !== 'string' || description.length > 2000)) {
            return res.status(400).json({ message: 'Invalid description' });
        }
        if (priority !== undefined && !TASK_PRIORITIES.includes(priority)) {
            return res.status(400).json({ message: 'Invalid priority' });
        }
        if (category !== undefined && (typeof category !== 'string' || category.trim().length > 100)) {
            return res.status(400).json({ message: 'Invalid category' });
        }
        if (
            dueDate !== undefined &&
            dueDate !== null &&
            (typeof dueDate !== 'string' || Number.isNaN(Date.parse(dueDate)))
        ) {
            return res.status(400).json({ message: 'Invalid due date' });
        }

        const firstTask = await Task.findOne({
            user: req.userId,
            status: { $ne: 'completed' },
        }).sort({ order: 1 }).select('order').lean();

        const task = await Task.create({
            title: title.trim(),
            description: description?.trim() || '',
            priority: priority || 'medium',
            category: category?.trim() || 'General',
            dueDate: dueDate || null,
            order: (firstTask?.order ?? 0) - 1,
            user: req.userId,
        });

        return res.status(201).json(task);
    } catch (error) {
        console.error('Failed to create task', { name: error?.name, code: error?.code });
        return res.status(500).json({ message: 'Server error' });
    }
};

const updateTask = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'Invalid task id' });
        }
        if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
            return res.status(400).json({ message: 'Invalid task payload' });
        }

        const allowedFields = ['title', 'description', 'subtasks', 'status', 'priority', 'category', 'dueDate'];
        const updates = {};
        for (const field of Object.keys(req.body)) {
            if (!allowedFields.includes(field)) {
                return res.status(400).json({ message: `Field cannot be updated: ${field}` });
            }
            updates[field] = req.body[field];
        }
        if (!Object.keys(updates).length) {
            return res.status(400).json({ message: 'No task fields provided' });
        }
        if (updates.title !== undefined) {
            if (typeof updates.title !== 'string' || !updates.title.trim() || updates.title.trim().length > 200) {
                return res.status(400).json({ message: 'Please add a valid title' });
            }
            updates.title = updates.title.trim();
        }
        if (updates.description !== undefined) {
            if (typeof updates.description !== 'string' || updates.description.length > 2000) {
                return res.status(400).json({ message: 'Invalid description' });
            }
            updates.description = updates.description.trim();
        }
        if (updates.priority !== undefined && !TASK_PRIORITIES.includes(updates.priority)) {
            return res.status(400).json({ message: 'Invalid priority' });
        }
        if (updates.status !== undefined && !TASK_STATUSES.includes(updates.status)) {
            return res.status(400).json({ message: 'Invalid status' });
        }
        if (updates.category !== undefined) {
            if (typeof updates.category !== 'string' || updates.category.trim().length > 100) {
                return res.status(400).json({ message: 'Invalid category' });
            }
            updates.category = updates.category.trim() || 'General';
        }
        if (updates.dueDate !== undefined && updates.dueDate !== null) {
            if (typeof updates.dueDate !== 'string' || Number.isNaN(Date.parse(updates.dueDate))) {
                return res.status(400).json({ message: 'Invalid due date' });
            }
            updates.dueDate = new Date(updates.dueDate);
        }
        if (updates.subtasks !== undefined) {
            if (!Array.isArray(updates.subtasks) || updates.subtasks.length > 100) {
                return res.status(400).json({ message: 'Invalid subtasks' });
            }
            for (const subtask of updates.subtasks) {
                if (
                    !subtask ||
                    typeof subtask.title !== 'string' ||
                    !subtask.title.trim() ||
                    subtask.title.trim().length > 200 ||
                    typeof subtask.completed !== 'boolean'
                ) {
                    return res.status(400).json({ message: 'Invalid subtask' });
                }
            }
            updates.subtasks = updates.subtasks.map((subtask) => ({
                title: subtask.title.trim(),
                completed: subtask.completed,
            }));
        }

        const task = await Task.findOneAndUpdate(
            { _id: req.params.id, user: req.userId },
            updates,
            { new: true, runValidators: true }
        );
        if (!task) {
            return res.status(404).json({ message: 'Task not found' });
        }
        return res.status(200).json(task);
    } catch (error) {
        console.error('Failed to update task', { name: error?.name, code: error?.code });
        return res.status(500).json({ message: 'Server error' });
    }
};

const deleteTask = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'Invalid task id' });
        }
        const task = await Task.findOneAndDelete({ _id: req.params.id, user: req.userId });
        if (!task) {
            return res.status(404).json({ message: 'Task not found' });
        }
        return res.status(200).json({ id: req.params.id });
    } catch (error) {
        console.error('Failed to delete task', { name: error?.name, code: error?.code });
        return res.status(500).json({ message: 'Server error' });
    }
};

const reorderTasks = async (req, res) => {
    try {
        const { status, tasks } = req.body || {};
        if (!['pending', 'completed'].includes(status) || !Array.isArray(tasks)) {
            return res.status(400).json({ message: 'Invalid task reorder payload' });
        }
        if (tasks.length > MAX_REORDER_ITEMS) {
            return res.status(400).json({ message: 'Too many tasks to reorder at once' });
        }
        const ids = tasks.map((task) => task?.id);
        if (
            ids.some((id) => !mongoose.isValidObjectId(id)) ||
            new Set(ids).size !== ids.length ||
            tasks.some((task, index) => task.order !== index)
        ) {
            return res.status(400).json({ message: 'Invalid task reorder payload' });
        }

        const statusFilter = status === 'completed' ? 'completed' : { $ne: 'completed' };
        const storedTasks = await Task.find({
            user: req.userId,
            status: statusFilter,
        }).select('_id').lean();
        const storedIds = new Set(storedTasks.map((task) => task._id.toString()));
        if (storedIds.size !== ids.length || ids.some((id) => !storedIds.has(id))) {
            return res.status(409).json({ message: 'Task list changed; reload before reordering' });
        }

        if (tasks.length) {
            await Task.bulkWrite(tasks.map((task) => ({
                updateOne: {
                    filter: { _id: task.id, user: req.userId, status: statusFilter },
                    update: { $set: { order: task.order } },
                },
            })));
        }
        return res.status(200).json({ message: 'Tasks reordered successfully' });
    } catch (error) {
        console.error('Failed to reorder tasks', { name: error?.name, code: error?.code });
        return res.status(500).json({ message: 'Server error' });
    }
};

module.exports = {
    getTasks,
    createTask,
    updateTask,
    deleteTask,
    reorderTasks,
};
