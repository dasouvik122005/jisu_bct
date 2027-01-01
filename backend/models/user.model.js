const mongoose = require('mongoose');
const userSchema = new mongoose.Schema({
    name:{
        type: String,
        required: [true, 'Please add a name'],
        trim: true,
        maxlength: 100,
    },
    email:{
        type: String,
        required: [true, 'Please add an email'],
        lowercase: true,
        trim: true,
        unique: true,
        index: true,
    },
    password:{
        type: String,
        required: [true, 'Please add a password'],
        select: false,
    },
    passwordChangedAt: {
        type: Date,
        default: null,
        select: false,
    },
    securityQuestion: {
        type: String,
        default: null,
    },
    securityAnswerHash: {
        type: String,
        default: null,
    },
    resetPasswordToken: {
        type: String,
        default: null,
    },
    resetPasswordExpires: {
        type: Date,
        default: null,
    },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);