const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const { default: Stripe } = require("stripe");
const jwt = require("jsonwebtoken");
require("dotenv").config();
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@practiceproject.bqp75eo.mongodb.net/?retryWrites=true&w=majority&appName=PracticeProject`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    const db = client.db("Real-Estate"); // database name
    const propertiesCollection = db.collection("Properties");
    const usersCollection = db.collection("Users");
    const reviewsCollection = db.collection("Reviews");
    const wishListsCollection = db.collection("Wishlists");
    const offersCollection = db.collection("Offers");

    const verifyToken = (req, res, next) => {
      const authHeader = req.headers.authorization;
      
      if (!authHeader) return res.status(401).send({ message: "Unauthorized" });
      const token = authHeader.split(" ")[1];
      
      console.log("token ", token);

      jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, decoded) => {
        if (err) return res.status(403).send({ message: "Forbidden" });
        req.decoded = decoded;
        console.log(req.decoded);
        next();
      });
    };



const verifyEmail = (req, res, next) => {
  const decodedEmail = req.decoded?.email;

  const email = req.query?.email || req.query?.agentEmail;
// const {email} = req.body;
  console.log(email);

  if (!email) {
    return next();
  }

  // ✅ If token has no email or mismatch, block
  if (!decodedEmail || decodedEmail !== email) {
    return res.status(403).send({ message: "forbidden email mismatch" });
  }

  next(); // ✅ emails match, allow route to continue
};

    app.post("/jwt", async (req, res) => {
      const user = req.body; // expects: { email: "user@gmail.com" }
      const token = jwt.sign(user, process.env.ACCESS_TOKEN_SECRET);
      // console.log('jwt token',token);
      res.send({ token });
    });

    // main
    app.get("/", (req, res) => {
      res.send("Real Estate Server Site");
    });

    //  all properties crud operation for agents
    app.get("/properties", async (req, res) => {
      const { agentEmail, verified, location, sort } = req.query;
      let query = {};

      if (agentEmail) {
        query.agentEmail = agentEmail;
      }

      if (verified) {
        query.verification = verified;
      }
      console.log("location", location);

      if (location) {
        // Case-insensitive regex for partial match in location
        query.location = { $regex: location, $options: "i" };
      }

      console.log("sort...", sort);

      let sortOption = { createdAt: -1 };
      if (sort === "low") {
        sortOption = { minPrice: 1 };
      } else if (sort === "high") {
        sortOption = { maxPrice: -1 };
      }
      try {
        const result = await propertiesCollection
          .find(query)
          .sort(sortOption)
          .toArray();

        res.send(result);
      } catch (err) {
        res
          .status(500)
          .send({ message: "Failed to fetch properties", error: err });
      }
    });

    app.get("/properties/:id",verifyToken, async (req, res) => {
      try {
        const propertyId = req.params.id;
        const query = { _id: new ObjectId(propertyId) };

        const property = await propertiesCollection.findOne(query);

        if (!property) {
          return res.status(404).send({ message: "Property not found" });
        }

        res.send(property);
      } catch (error) {
        res
          .status(500)
          .send({ message: "Failed to fetch property", error: error.message });
      }
    });
    app.get("/advertised-properties", async (req, res) => {
      const result = await propertiesCollection
        .find({ advertised: true, verification: "verified" })
        .sort({ createdAt: -1 })
        .toArray();
      res.send(result);
    });

    app.post("/properties", async (req, res) => {
      try {
        const newProperty = req.body;

        console.log("Adding property:", newProperty);

        const result = await propertiesCollection.insertOne(newProperty);
        res.send(result); // returns { acknowledged: true, insertedId: ... }
      } catch (error) {
        console.error("Error adding property:", error.message);
        res.status(500).send({ error: "Failed to add property" });
      }
    });

    app.put("/properties/:id", async (req, res) => {
      const id = req.params.id;
      const updatedData = req.body;

      const filter = { _id: new ObjectId(id) };
      const updateDoc = {
        $set: {
          title: updatedData.title,
          location: updatedData.location,
          image: updatedData.image,
          agentName: updatedData.agentName,
          agentEmail: updatedData.agentEmail,
          minPrice: updatedData.minPrice,
          maxPrice: updatedData.maxPrice,
          priceRange: updatedData.priceRange,
          // optional: reset verification to pending again if updating
          verification: "pending",
          updatedAt: new Date(),
        },
      };

      const result = await propertiesCollection.updateOne(filter, updateDoc);
      res.send(result);
    });

    app.delete("/properties/:id", async (req, res) => {
      const id = req.params.id;
      const result = await propertiesCollection.deleteOne({
        _id: new ObjectId(id),
      });
      res.send(result);
    });

    app.patch("/properties/sold/:id", async (req, res) => {
      try {
        const propertyId = req.params.id;
        const result = await propertiesCollection.updateOne(
          { _id: new ObjectId(propertyId) },
          { $set: { verification: "Sold" } }
        );
        res.send(result);
      } catch (error) {
        res
          .status(500)
          .send({ message: "Failed to update property status", error });
      }
    });

    //status update by admin, --> reject or
    app.patch("/properties/:id", async (req, res) => {
      const { id } = req.params;
      const { verificationStatus } = req.body;
      console.log(verificationStatus);
      let status = "";
      if (verificationStatus === "rejected") {
        status = "Unavailable";
      }
      if (verificationStatus === "verified") {
        status = "Available";
      }
      const result = await propertiesCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { verification: verificationStatus, status } }
      );
      res.send(result);
    });
    app.patch("/properties/advertise/:id", async (req, res) => {
      try {
        const id = req.params.id;
        const result = await propertiesCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { advertised: true } }
        );
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Failed to advertise", error });
      }
    });

    // user section

    app.get("/reviews/latest", async (req, res) => {
      try {
        const reviews = await reviewsCollection
          .find({})
          .sort({ timestamp: -1 }) // Sort by latest
          .limit(3)
          .toArray();
        res.send(reviews);
      } catch (error) {
        res.status(500).send({ message: "Failed to fetch reviews", error });
      }
    });

    app.get("/reviews/:propertyId",verifyToken, async (req, res) => {
      const propertyId = req.params.propertyId;

      const reviews = await reviewsCollection
        .find({ propertyId })
        .sort({ timestamp: -1 })
        .toArray();
      res.send(reviews);
    });
    app.get("/reviews",verifyToken, async (req, res) => {
      const { email } = req.query;
      let query = {};

      if (email) {
        query = { reviewerEmail: email };
      }
      const reviews = await reviewsCollection
        .find(query)
        .sort({ timestamp: -1 })
        .toArray();

      res.send(reviews);
    });

    app.post("/reviews", async (req, res) => {
      const data = req.body;
      const result = await reviewsCollection.insertOne(data);
      res.send(result);
    });

    app.delete("/reviews/:id", async (req, res) => {
      const reviewId = req.params.id;

      try {
        const result = await reviewsCollection.deleteOne({
          _id: new ObjectId(reviewId),
        });

        if (result.deletedCount > 0) {
          res.status(200).send({
            message: "Review deleted",
            deletedCount: result.deletedCount,
          });
        } else {
          res.status(404).send({ message: "Review not found" });
        }
      } catch (error) {
        console.error("Error deleting review:", error);
        res.status(500).send({ message: "Server error" });
      }
    });

    // Assuming you have a collection named 'wishlist'
    app.get("/wishlist",verifyToken, async (req, res) => {
      try {
        const email = req.query.email;
        // Make sure email is provided
        if (!email) {
          return res.status(400).send({ error: "Email is required" });
        }
        const wishlist = await wishListsCollection
          .find({ userEmail: email })
          .toArray();
        res.send(wishlist);
      } catch (error) {
        console.error("Error fetching wishlist:", error);
        res.status(500).send({ error: "Server error" });
      }
    });

    const { ObjectId } = require("mongodb");

    app.get("/wishlist/:id",verifyToken, async (req, res) => {
      try {
        const id = req.params.id;
        const wishlistItem = await wishListsCollection.findOne({
          _id: new ObjectId(id),
        });
        if (!wishlistItem) {
          return res.status(404).send({ message: "Wishlist item not found" });
        }
        res.send(wishlistItem);
      } catch (error) {
        console.error("Error fetching wishlist item:", error);
        res
          .status(500)
          .send({ message: "Failed to fetch wishlist item", error });
      }
    });

    app.post("/wishlist", async (req, res) => {
      const data = req.body;
      let { propertyId, userEmail } = data;
      // console.log(propertyId);
      try {
        // Check for existing item
        const existing = await wishListsCollection.findOne({
          propertyId,
          userEmail,
        });
        if (existing) {
          return res
            .status(400)
            .send({ message: "Already added to wishlist!" });
        }
        // Insert if not exists
        const result = await wishListsCollection.insertOne(data);
        res.send(result);
      } catch (error) {
        console.error("Error adding to wishlist:", error);
        res.status(500).send({ error: "Internal server error" });
      }
    });

    app.delete("/wishlist/:id", async (req, res) => {
      try {
        const id = req.params.id;
        console.log("hihi");
        const result = await wishListsCollection.deleteOne({
          _id: new ObjectId(id),
        });
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Deletion failed", error });
      }
    });

    //  user api for make an offer
    app.get("/offers",verifyToken, async (req, res) => {
      try {
        let { email } = req.query;
        let query = {};
        if (email) {
          query = { buyerEmail: email };
        }
        const result = await offersCollection.find(query).toArray();
        res.send(result);
      } catch (error) {
        console.error("Failed to fetch offers:", error);
        res.status(500).send({ message: "Internal server error", error });
      }
    });

    app.get("/offers/sold",verifyToken, async (req, res) => {
      const agentEmail = req.query.agentEmail;
      try {
        const soldOffers = await offersCollection
          .find({ agentEmail, status: "bought" })
          .sort({ buyingDate: -1 })
          .toArray();

        res.send(soldOffers);
      } catch (error) {
        res
          .status(500)
          .send({ message: "Failed to load sold properties", error });
      }
    });

    app.get("/offer/:id",verifyToken, async (req, res) => {
      try {
        const offerId = req.params.id;
        console.log("offer id ", offerId);

        const result = await offersCollection.findOne({
          _id: new ObjectId(offerId),
        });
        res.send(result);
      } catch (error) {
        console.error("Error in /offer/:id", error);
        res.status(500).send({
          message: "Failed to fetch offer with property details",
          error,
        });
      }
    });

    app.post("/offers", async (req, res) => {
      try {
        const newOffer = req.body;
        const { propertyId, buyerEmail } = newOffer;

        // Check if this user already made an offer for this property
        const existingOffer = await offersCollection.findOne({
          propertyId,
          buyerEmail,
        });

        if (existingOffer) {
          return res.status(400).send({
            success: false,
            message: "You have already made an offer for this property.",
          });
        }

        // Insert the new offer
        // newOffer.status = "pending";
        // newOffer.createdAt = new Date();
        const result = await offersCollection.insertOne(newOffer);
        res.send({ success: true, result });
      } catch (error) {
        res
          .status(500)
          .send({ success: false, message: "Offer creation failed", error });
      }
    });

    app.delete("/offers/:id", async (req, res) => {
      try {
        const id = req.params.id;

        const result = await offersCollection.deleteOne({
          _id: new ObjectId(id),
        });

        if (result.deletedCount > 0) {
          res.send({ success: true, message: "Offer deleted successfully." });
        } else {
          res.status(404).send({ success: false, message: "Offer not found." });
        }
      } catch (error) {
        res.status(500).send({
          success: false,
          message: "Failed to delete the offer.",
          error: error.message,
        });
      }
    });

    // agent offer vision
    app.get("/agent/offers",verifyToken, async (req, res) => {
      const email = req.query.email;
      const offers = await offersCollection
        .find({ agentEmail: email })
        .toArray();
      res.send(offers);
    });

    app.patch("/agent/offers/:id", async (req, res) => {
      const id = req.params.id;
      const { decision, propertyId } = req.body;
      const result = await offersCollection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            status: decision,
          },
        }
      );
      if (decision === "accepted") {
        // Automatically reject all other offers for the same property
        await offersCollection.updateMany(
          {
            propertyId: propertyId,
            _id: { $ne: new ObjectId(id) },
          },
          {
            $set: { status: "rejected" },
          }
        );
      }

      res.send(result);
    });

    //  user api's

    app.get("/users",verifyToken, async (req, res) => {
      try {
        const users = await usersCollection.find().toArray();
        res.send(users);
      } catch (error) {
        res.status(500).send({ message: "Failed to fetch users", error });
      }
    });

    app.get("/users/:email",verifyToken, async (req, res) => {
      try {
        const email = req.params.email;
        const result = await usersCollection.findOne({ email });
        if (!result) return res.status(404).send({ message: "User not found" });
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Failed to get user", error });
      }
    });

    app.post("/users", async (req, res) => {
      try {
        const user = req.body;
        const existing = await usersCollection.findOne({
          email: user.email,
          by: user.by,
        });

        if (existing) {
          return res.status(200).send({ message: "User already exists" });
        }

        const result = await usersCollection.insertOne(user);
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Failed to save user", error });
      }
    });

    app.patch("/users/role/:id", async (req, res) => {
      const id = req.params.id;
      const { role } = req.body;

      try {
        const result = await usersCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { role } }
        );
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Role update failed", error });
      }
    });

    app.patch("/users/fraud/:id", async (req, res) => {
      const id = req.params.id;

      try {
        // 1. Update user role to fraud
        const updateUser = await usersCollection.updateOne(
          { _id: new ObjectId(id) },
          { $set: { role: "fraud" } }
        );

        // 2. Remove all properties added by this agent from All Properties
        const agent = await usersCollection.findOne({ _id: new ObjectId(id) });
        const removeProperties = await propertiesCollection.deleteMany({
          agentEmail: agent.email,
        });

        res.send({
          message: "User marked as fraud and properties removed.",
          updateUser,
          removeProperties,
        });
      } catch (error) {
        res.status(500).send({ message: "Failed to mark as fraud", error });
      }
    });

    app.delete("/users/:id", async (req, res) => {
      const id = req.params.id;
      const { email } = req.query;

      try {
        const deleteResult = await usersCollection.deleteOne({
          _id: new ObjectId(id),
        });

        // Optional: Also remove from Firebase Auth using Admin SDK
        // await admin.auth().getUserByEmail(email).then(user => admin.auth().deleteUser(user.uid));

        res.send({ success: true, deleteResult });
      } catch (error) {
        res
          .status(500)
          .send({ success: false, message: "Failed to delete user", error });
      }
    });

    //  stripe payment Api s

    app.post("/create-payment-intent", async (req, res) => {
      const { price } = req.body;
      console.log("up", price);

      const amount = parseInt(price * 100); // Stripe uses cents

      try {
        const paymentIntent = await stripe.paymentIntents.create({
          amount,
          currency: "usd",
          payment_method_types: ["card"],
        });
        console.log("payment done", paymentIntent);
        res.send({
          clientSecret: paymentIntent.client_secret,
        });

        // res.send(paymentIntent)
      } catch (error) {
        res.status(500).send({ message: "Stripe error", error });
      }
    });

    app.patch("/offers/payment", async (req, res) => {
      const { offerId, transactionId, status } = req.body;

      const result = await offersCollection.updateOne(
        { _id: new ObjectId(offerId) },
        {
          $set: {
            status,
            transactionId,
          },
        }
      );

      res.send(result);
    });
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
