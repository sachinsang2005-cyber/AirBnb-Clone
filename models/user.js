// passport : Passport is an authentication middleware for Node.js 
// used to authenticate users using different strategies such as username–password, 
// Google, GitHub, Facebook, etc.
// npm i passport
// npm i passport-local
// npm i passport-local-mongoose
const mongoose = require("mongoose");

// FIX: handle default export properly
const passportLocalMongoose = require("passport-local-mongoose");

const userSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
    },
});

// IMPORTANT FIX LINE 👇
userSchema.plugin(passportLocalMongoose.default || passportLocalMongoose);

module.exports = mongoose.model("User", userSchema);
