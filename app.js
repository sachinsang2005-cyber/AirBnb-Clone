if(process.env.NODE_ENV != "production"){
    require('dotenv').config();
}

const express = require("express");
const mongoose = require("mongoose");
const methodOverride = require("method-override");
const path = require("path");
const Listing = require("./models/listing.js");
const Review = require("./models/review.js");
const ejsmate = require("ejs-mate");
const ExpressError = require("./utils/expressError.js");
const cookieParser = require("cookie-parser");
const passport = require("passport");
const LocalStrategy = require("passport-local");
const User = require("./models/user.js");
const session = require("express-session");   // 🔴 REQUIRED for passport
const flash = require("connect-flash");
const multer  = require("multer");



const { storage } = require("./cloudconfig");
// multer setup
const upload = multer({ storage });


const app = express();

// =================== SESSION SETUP =================== //
// passport needs session to remember logged-in user
const sessionOptions = {
    secret: "mysupersecretkey",
    resave: false,
    saveUninitialized: false
};

app.use(session(sessionOptions));
app.use(flash());

// serve uploaded images
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// flash messages available in all templates
app.use((req, res, next) => {
    res.locals.success = req.flash("success");
    res.locals.error = req.flash("error");
    res.locals.currentUser = req.user;
    next();
});

// =================== PASSPORT SETUP =================== //

// passport.initialize() : middleware that initialize passport
app.use(passport.initialize());

// passport.session() : A web application needs the ability to identify user as they browse from page to page
// this series of req and res , associated with user -----> known as session
app.use(passport.session());

passport.use(new LocalStrategy(User.authenticate()));
passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

// =================== OTHER MIDDLEWARE =================== //

app.use(cookieParser("joke"));   // signed cookies
// app.use(cookieParser()) // for the normal cookies

app.use(express.static(path.join(__dirname, "public")));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride("_method"));
app.engine("ejs", ejsmate);

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// =================== MONGODB CONNECTION =================== //

mongoose.connect("mongodb://127.0.0.1:27017/travel")
    .then(() => console.log("MongoDB Connected"))
    .catch((err) => console.log(err));

// =================== ROUTES =================== //


// simple cookie example
app.get("/getcookies", (req, res) => {
    res.cookie("Made_In", "Pakistan");
    res.cookie("Type", "gulzar");
    console.log("Cookies: ", req.cookies);
    res.send("Cookies have been set");
});

// A cookie is a small piece of data stored in the user’s browser by a website, 
// which is sent back to the server with every request to remember 
// information about the user.

//A cookie is used to remember users and their data, like:
// login status
// preferences (theme, language)
// session information

// signed cookies
app.get("/signcook", (req, res) => {
    res.cookie("game", "sekiro", { signed: true });
    res.send("signed cookies..");
});

// ---------------- AUTH ROUTES ---------------- //

// sign up functionality
app.get("/listings/signup", (req, res) => {
    res.render("listings/signup");
});

app.post("/listings/signup", async (req, res) => {
    try {
        let { username, email, password } = req.body;
        const newUser = new User({ email, username });
        const registeredUser = await User.register(newUser, password);

        // auto login after signup
        req.login(registeredUser, (err) => {
            if (err) return next(err);
            req.flash("success", "Welcome! Account created successfully");
            res.redirect("/listings");
        });
    } catch (err) {
        req.flash("error", err.message);
        res.redirect("/listings/signup");
    }
});

// login functionality
app.get("/listings/login", (req, res) => {
    res.render("listings/login");
});

app.post(
    "/listings/login",
    passport.authenticate("local", {
        failureFlash: true,
        failureRedirect: "/listings/login"
    }),
    (req, res) => {
        req.flash("success", "Welcome back!");
        res.redirect("/listings");
    }
);

// logout
app.get("/logout", (req, res, next) => {
    req.logout((err) => {
        if (err) return next(err);
        req.flash("success", "Logged out successfully");
        res.redirect("/listings");
    });
});

// so we need to create a function islogged in for the authorization
function isLoggedIn(req, res, next) {
    if (!req.isAuthenticated()) {
        req.flash("error", "you must be logged in..");
        return res.redirect("/listings/login");
    }
    next();
}

// for authorization we now build isOwner function
async function isOwner(req, res, next) {
    let { id } = req.params;
    let listing = await Listing.findById(id);

    if (!listing.owner.equals(req.user._id)) {
        req.flash("error", "you are not allowed to do that ... ");
        return res.redirect(`/listings/${id}`);
    }
    next();
}

// this is home route
app.get("/", (req, res) => {
    res.redirect("/listings");
});

// Home -> all listings
app.get("/listings", async (req, res) => {
    let alllisting = await Listing.find({});
    res.render("listings/index", { alllisting });
});

// New listing form (IMPORTANT: must be before :id)
app.get("/listings/new", isLoggedIn, (req, res) => {
    res.render("listings/new");
});

// Create new listing
app.post(
    "/listings",
    isLoggedIn,
    upload.single("image"),   // 🔴 MUST match input name="image"
    async (req, res, next) => {
        try {
            let newListing = new Listing(req.body.listing);
            newListing.owner = req.user._id;

            // multer adds this
            if (req.file) {
                newListing.image = req.file.path;
            }

            await newListing.save();
            req.flash("success", "new hotel added");
            res.redirect("/listings");
        } catch (err) {
            next(err);
        }
    }
);

// Show a single listing
app.get("/listings/:id", async (req, res, next) => {
    let { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
        return next(new ExpressError(400, "Invalid Listing ID"));
    }

    let list = await Listing.findById(id).populate("reviews");
    if (!list) {
        return next(new ExpressError(404, "Listing not found"));
    }

    res.render("listings/show", { list });
});

// Edit form
app.get("/listings/:id/edit", isLoggedIn, isOwner, async (req, res) => {
    let list = await Listing.findById(req.params.id);
    res.render("listings/edit", { list });
});

// Update listing (FINAL FIX)
app.put(
    "/listings/:id",
    isLoggedIn,
    isOwner,
    upload.single("image"),
    async (req, res, next) => {
        try {
            let { id } = req.params;

            // 1️⃣ Find listing first
            let listing = await Listing.findById(id);

            // 2️⃣ Update text fields ONLY if they exist
            if (req.body.listing) {
                listing.title = req.body.listing.title;
                listing.description = req.body.listing.description;
                listing.price = req.body.listing.price;
                listing.location = req.body.listing.location;
                listing.country = req.body.listing.country;
            }

            // 3️⃣ Update image ONLY if uploaded
            if (req.file) {
                listing.image = req.file.path;
            }

            // 4️⃣ Save once
            await listing.save();

            req.flash("success", "hotel updated");
            res.redirect(`/listings/${id}`);
        } catch (err) {
            next(err);
        }
    }
);



// Delete listing
app.delete("/listings/:id", isLoggedIn, isOwner, async (req, res, next) => {
    try {
        let { id } = req.params;
        await Listing.findByIdAndDelete(id);
        req.flash("error", "hotel deleted successfully....");
        res.redirect("/listings");
    } catch (err) {
        next(err);
    }
});

// Review Post Route
app.post("/listings/:id/reviews", async (req, res) => {
    let listing = await Listing.findById(req.params.id);
    let newReview = new Review(req.body.review);
    listing.reviews.push(newReview);
    await newReview.save();
    await listing.save();
    res.redirect(`/listings/${listing._id}`);
});

// Catch-all route (for all undefined paths)
// ⚠️ MUST BE LAST ROUTE
app.all(/.*/, (req, res, next) => {
    next(new ExpressError(404, "Page not found"));
});

// Error-handling middleware (must be last)
app.use((err, req, res, next) => {
    const { statusCode = 500, message = "Something went wrong" } = err;
    res.status(statusCode).send(message);
});

// =================== SERVER =================== //

app.listen(8080, () => {
    console.log("Server running on http://localhost:8080");
});

// Express Routers ----> are way to organize your Express application such that our app.js file does not get too big and unmanageable.
// const router = express.Route()