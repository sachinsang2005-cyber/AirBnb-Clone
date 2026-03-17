const mongoose=require("mongoose");
const { title, ref } = require("process");


const listingSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true
    },
    
    price: Number,
    location: String,
    description: String,
    image: {
        type: String,
        default: "https://via.placeholder.com/150"  // default image if none provided
    },
    country: String,

    owner : {
        type : mongoose.Schema.Types.ObjectId,
        ref : "User"
    },

    
    reviews : [
        {
            type : mongoose.Schema.Types.ObjectId,
            ref : "Review"
        }
    ]
})


const Listing = mongoose.model("Listing", listingSchema);
module.exports = Listing;



