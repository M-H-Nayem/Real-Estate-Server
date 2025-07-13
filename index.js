const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const { default: Stripe } = require("stripe");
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
    // let propertiesCollection = client.db("All-Properties").collection("Properties")

    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();

    const db = client.db("Real-Estate"); // database name
    const propertiesCollection = db.collection("All-Properties");
    const usersCollection = db.collection("Users");
    // const soldPropertiesCollection = db.collection("Sold-Properties");
    const reviewsCollection = db.collection("Reviews");
    const wishListsCollection = db.collection("Wishlists");
    const offersCollection = db.collection("Offers");

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );

    // main
    app.get("/", (req, res) => {
      res.send("Real Estate Server Site");
    });

    //  all properties crud operation for agents
    app.get("/properties", async (req, res) => {
      const { agentEmail, verified } = req.query;
      let query = {};
      if (agentEmail) {
        query = { agentEmail };
      }
      if (verified) {
        query = { verification: verified };
      }
      const result = await propertiesCollection
        .find(query)
        .sort({ createdAt: -1 })
        .toArray();
      res.send(result);
    });

    app.get("/properties/:id", async (req, res) => {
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

    // sold properties
    // app.get("/sold-properties", async (req, res) => {
    //   const agentEmail = req.query.agentEmail;

    //   const result = await soldPropertiesCollection
    //     .find({ agentEmail, status: "bought" }) // Only sold properties
    //     .toArray();

    //   res.send(result);
    //   });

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

    // user section

    app.get("/reviews/:propertyId", async (req, res) => {
      const propertyId = req.params.propertyId;

      const reviews = await reviewsCollection
        .find({ propertyId })
        .sort({ timestamp: -1 })
        .toArray();
      res.send(reviews);
    });
    app.get("/reviews", async (req, res) => {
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
    app.get("/wishlist", async (req, res) => {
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

    app.get("/wishlist/:id", async (req, res) => {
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
    app.get("/offers", async (req, res) => {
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

    app.get("/offers/sold", async (req, res) => {
  const agentEmail = req.query.agentEmail;
  try {
    const soldOffers = await offersCollection
      .find({ agentEmail, status: "bought" })
      .sort({ buyingDate: -1 })
      .toArray();

    res.send(soldOffers);
  } catch (error) {
    res.status(500).send({ message: "Failed to load sold properties", error });
  }
});

    app.get("/offer/:id", async (req, res) => {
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

    // app.post("/offers", async (req, res) => {
    //   try {
    //     const offer = req.body;
    //     offer.createdAt = new Date();
    //     const result = await offersCollection.insertOne(offer);
    //     res.send(result);
    //   } catch (err) {
    //     res.status(500).send({ message: "Failed to submit offer", error: err });
    //   }
    // });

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
    app.get("/agent/offers", async (req, res) => {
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

    app.get("/users", async (req, res) => {
      try {
        const users = await usersCollection.find().toArray();
        res.send(users);
      } catch (error) {
        res.status(500).send({ message: "Failed to fetch users", error });
      }
    });

    app.get("/users/:email", async (req, res) => {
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
        const existing = await usersCollection.findOne({ email: user.email });

        if (existing) {
          return res.status(400).send({ message: "User already exists" });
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

    // app.patch("/users/fraud/:id", async (req, res) => {
    //   const id = req.params.id;
    //   const { email } = req.body;

    //   try {
    //     const updateUser = await usersCollection.updateOne(
    //       { _id: new ObjectId(id) },
    //       { $set: { fraud: true } }
    //     );

    //     const deleteProperties = await propertiesCollection.deleteMany({
    //       agentEmail: email,
    //     });

    //     res.send({ updateUser, deletedProperties: deleteProperties });
    //   } catch (error) {
    //     res.status(500).send({ message: "Fraud marking failed", error });
    //   }
    // });

    // PATCH: Mark an agent as fraud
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
