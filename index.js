const dotenv=require('dotenv');
const express=require('express');
const cors=require('cors');
dotenv.config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const stripe = require('stripe')(process.env.PAYMENT_GATEWAY_KEY); 
const app =express();
const port=process.env.PORT || 3000;


app.use(cors())
app.use(express.json())


const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.nywi6wf.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {

    const db=client.db('lifeInsurancePolicy');
    const policyCollection=db.collection('allPolicy');
    const applicationCollection=db.collection("allApplication");
    const newsLetterCollection=db.collection('subscribers');



  app.get('/allPolicies',async(req,res)=>{
    const result =await policyCollection.find().toArray()
    res.send(result)
  })
  app.get('/allPolicies/:id',async(req,res)=>{
    const id= req.params.id
    const query={
        _id: new ObjectId(id)
    }
    const result =await policyCollection.findOne(query)
    res.send(result)
  })

app.post('/allApplication',async(req,res)=>{
    const application=req.body;
    const result=await applicationCollection.insertOne(application)
    res.send(result)
})

app.post('/subscribers',async(req,res)=>{
    const subscribers= req.body;
    const result=await newsLetterCollection.insertOne(subscribers);
    res.send(result)
})






    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();
    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } 
  
  finally {


  }
}
run().catch(console.dir);







app.get('/',(req,res)=>{
    res.send('assignment 12 is cooking')
})
app.post('/create-payment-intent', async (req, res) => {
  const { amount } = req.body; // amount in cents (e.g. 1000 = $10.00)

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amount,
      currency: 'usd',
      payment_method_types: ['card'],
    });

    res.send({
      clientSecret: paymentIntent.client_secret,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: err.message });
  }
});



app.listen(port,()=>{
    console.log(`server is running at ${port}`)
})