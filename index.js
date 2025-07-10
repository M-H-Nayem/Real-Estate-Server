const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
require("dotenv").config();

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
    const usersCollection = db.collection("users");
    const soldPropertiesCollection = db.collection("Sold-Properties");
    const reviewsCollection = db.collection("Reviews");
    const wishListsCollection = db.collection("Wishlists");

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );

    // main
    app.get("/", (req, res) => {
      res.send("Real Estate Server Site");
    });

    //  all properties crud operation
    app.get("/properties", async (req, res) => {
      const {agentEmail ,verified } = req.query;
      let query = {}
      if (agentEmail) {
        query={agentEmail}
      }
      if (verified) {
         query={verification:verified}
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


  // admin status update , --> reject or 
  app.patch("/properties/:id", async (req, res) => {
  const { id } = req.params;
  const { verificationStatus } = req.body;
console.log(verificationStatus);
let status =''
if (verificationStatus==="rejected") {
  status="Unavailable"
}
if (verificationStatus==="verified") {
  status="Available"
}
  const result = await propertiesCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: { verification: verificationStatus ,status } }
  );
  res.send(result);
});


// user review

app.get("/reviews/:propertyId", async (req, res) => {
  const propertyId = req.params.propertyId;
  const reviews = await reviewsCollection
    .find({ propertyId })
    .sort({ timestamp: -1 })
    .toArray();
  res.send(reviews);
});

app.post("/reviews", async (req, res) => {
  const data = req.body;
  const result = await reviewsCollection.insertOne(data);
  res.send(result);
});


// Assuming you have a collection named 'wishlist'
app.get("/wishlist", async (req, res) => {
  try {
    const email = req.query.email;

    // Make sure email is provided
    if (!email) {
      return res.status(400).send({ error: "Email is required" });
    }

    const wishlist = await wishListsCollection.find({ userEmail: email }).toArray();
    res.send(wishlist);
  } catch (error) {
    console.error("Error fetching wishlist:", error);
    res.status(500).send({ error: "Server error" });
  }
});


app.post("/wishlist", async (req, res) => {
  const data = req.body;
  let {propertyId,userEmail }=data
  // console.log(propertyId);

try {
    // Check for existing item
    const existing = await wishListsCollection.findOne({
      propertyId,
      userEmail,
    });

    if (existing) {
      return res.status(400).send({ message: "Already added to wishlist!" });
    }

    // Insert if not exists
    const result = await wishListsCollection.insertOne(data);
    res.send(result);

  } catch (error) {
    console.error("Error adding to wishlist:", error);
    res.status(500).send({ error: "Internal server error" });
  }

  // const result = await wishListsCollection.insertOne(data);
  // res.send(result);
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
