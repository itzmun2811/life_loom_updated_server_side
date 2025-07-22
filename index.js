const dotenv=require('dotenv');
const express=require('express');
const cors=require('cors');
dotenv.config();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const jwt =require('jsonwebtoken')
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

const verifyJWT =(req,res,next)=>{
  const token =req?.headers?.authorization?.split(' ')[1];
  if(!token){
    return res.status(401).send({message:"unauthorized access"})
  }
  jwt.verify(token,process.env.JWT_SECRET_KEY,(err,decoded)=>{
    if(err){
      console.log(err)
      return res.status(401).send({message:"Unauthorized access"})
    }
    req.tokenEmail=decoded.email
    next()
  })
}









async function run() {
  try {

    const db=client.db('lifeInsurancePolicy');
    const policyCollection=db.collection('allPolicy');
    const applicationCollection=db.collection("allApplication");
    const newsLetterCollection=db.collection('subscribers');
    const usersCollections =db.collection('users');
    const agentCollections =db.collection('agents');
    const blogCollections =db.collection('blogs');
    const reviewsCollection =db.collection('reviews');
    const claimPolicyCollection =db.collection('claimPolicy');

    app.post('/jwt',(req,res)=>{
      const user ={email:req.body.email};
      console.log(user);

     const token=jwt.sign(user,process.env.JWT_SECRET_KEY,{
      expiresIn:'7d',
     })
      res.send({token:token,message:'jwt created successfully'})
    })

  app.post('/allPolicies',async(req,res)=>{
    const policy =req.body;
    const result=await policyCollection.insertOne(policy);
    res.send(result)
  })

  
app.get('/getAllPolicy', async (req, res) => {
  const search = req.query.search || '';
  const category = req.query.category || '';
  const page = parseInt(req.query.page) || 1;
  const limit = 9;
  const skip = (page - 1) * limit;

  const query = {};

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { category: { $regex: search, $options: 'i' } },
    ];
  }

  if (category) {
    query.category = category;
  }

  const total = await policyCollection.countDocuments(query);
  const policies = await policyCollection.find(query).skip(skip).limit(limit).toArray();

  res.send({
    policies,
    totalPages: Math.ceil(total / limit),
  });
});
app.get('/policy-categories', async (req, res) => {
  const categories = await policyCollection.aggregate([
  {
    $group: {
      _id: {
        $trim: { input: "$category" } 
      }
    }
  },
  {
    $sort: { _id: 1 }
  }
]).toArray();
const cleanedCategories = categories.map(c => c._id);
res.send(cleanedCategories)

});



app.get('/popularPolicies', async (req, res) => {
  
const policies = await policyCollection.find({}).sort({ purchaseCount: -1 })
      .limit(6)
      .toArray();

res.send(policies)

});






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


app.post('/users', async (req, res) => {
  const email = req.body.email;
  const userExists = await usersCollections.findOne({ email: email });

  if (userExists) {
    // ✅ FIXED: updateOne must use { email: email } as the filter, not just email
    const result = await usersCollections.updateOne(
      { email: email },
      {
        $set: { last_log_in: new Date().toISOString() },
      }
    );
    return res.send(result);
  } else {
    const user = req.body;
    const result = await usersCollections.insertOne(user);
    res.send(result);
  }
});

   
     
    
      

    
app.get('/users',async(req,res)=>{
    const role=req.query.role;
    if(role === "admin"){
   const result =await usersCollections.find().toArray();
    res.send(result)
    }
    else{
 
    res.status(403).send({ message: 'Unauthorized' });
  
    }
    
   
})

app.get('/users/:email/role',async(req,res)=>{
    const email=req.params.email;
   
        if (!email) {
      return res.status(400).send({ message: 'Email is required' });
    }
   const user=await usersCollections.findOne({email});
   if(!user){
   
      return res.status(404).send({ message: 'unauthorized access' });
 
   }
   res.send({role: user.role || 'customer'})
})

app.patch('/users/promote/:id',async(req,res)=>{
  const id=req.params.id;
  const filter={_id: new ObjectId(id)};
  const updatedDoc={
    $set:{
      role:"agent"
    }
  }
  const result=await usersCollections.updateOne(filter,updatedDoc);
  res.send(result)

})
app.patch('/users/demote/:id',async(req,res)=>{
  const id=req.params.id;
  const filter={_id: new ObjectId(id)};
  const updatedDoc={
    $set:{
      role:"customer"
    }
  }
  const result=await usersCollections.updateOne(filter,updatedDoc);
  res.send(result)

})
app.get('/myPolicies',async(req,res)=>{
    const email=req.query.email;
    if (!email) {
      return res.status(400).send({ message: 'Email is required' });
    }
    const query = { email } ;
    const result=await applicationCollection.find(query).toArray();
    res.send(result)
})
app.get('/claimPolicy', async (req, res) => {
  const email = req.query.email;
  if (!email) {
    return res.status(400).send({ message: 'Email is required' });
  }

  const query = {
    email,
    status: 'Approved' 
  };

  const result = await applicationCollection.find(query).toArray();
  res.send(result);
});
 app.post('/allPolicyClaim',async(req,res)=>{
   const claimPolicy=req.body;
   const result =await claimPolicyCollection.insertOne(claimPolicy);
   res.send(result)
 })
 
app.get('/policyClaims', async (req, res) => {

  const agentEmail = req.query.agentEmail;

  const query = {
    status:'pending'
  };

  if (agentEmail) {
    query.agentEmail = agentEmail;
  }

  const result = await claimPolicyCollection.find(query).toArray();
  res.send(result);
});
app.get('/policyClaimsByUser', async (req, res) => {
  const email = req.query.email;
  const result = await claimPolicyCollection.find({ email }).toArray();
  res.send(result);
});
app.patch('/policyClaims/:id',async(req,res)=>{
  const id=req.params.id;
  const filter={
    _id: new ObjectId(id)
  }
  const updatedStatus={
    $set:{
      status:'approved'
    }
  }
  const result=await claimPolicyCollection.updateOne(filter,updatedStatus);
  res.send(result)
})
 
app.get('/allApplication',async(req,res)=>{

    const role=req.query.role;

    if(role ==="admin"){
    const result=await applicationCollection.find().toArray();
    res.send(result)
    }
    else {
    res.status(403).send({ message: 'Unauthorized' });
  }
   
})
app.get('/policy/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const policy = await applicationCollection.findOne({ _id: new ObjectId(id) });
    if (!policy) {
      return res.status(404).send({ message: 'Policy not found' });
    }
    res.send(policy);
  } catch (err) {
    res.status(500).send({ error: err.message });
  }
});
app.patch('/policy-paid/:id', async (req, res) => {
  const policyId = req.params.id;
  const { transactionId } = req.body;

  try {
    const result = await applicationCollection.updateOne(
      { _id: new ObjectId(policyId) },
      {
        $set: {
          paymentStatus: 'paid',
          transactionId,
          paidAt: new Date(),
        },
      }
    );

    if (result.modifiedCount > 0) {
      res.send({ success: true, message: 'Payment successful and policy updated.' });
    } else {
      res.status(400).send({ success: false, message: 'Policy not updated.' });
    }
  } catch (err) {
    res.status(500).send({ error: err.message });
  }
});

app.post('/create-payment-intent', async (req, res) => {
  const { amount } = req.body;

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amount * 100, // Stripe expects amount in cents
      currency: currency || 'usd',
      payment_method_types: ['card'],
    });

    res.send({
      clientSecret: paymentIntent.client_secret,
    });
  } catch (err) {
    res.status(500).send({ error: err.message });
  }
});

app.patch('/applications/status/:id', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;


    const result = await applicationCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { status } }
    );
    res.send(result)
});

app.patch('/policies/increase/:id', async (req, res) => {
  const { id } = req.params;

 
    const result = await policyCollection.updateOne(
      { _id: new ObjectId(id) },
      { $inc: { purchaseCount: 1 } })
     
   res.send(result)
   
});





app.patch('/assign-agent/:id', async (req, res) => {
  const { agentEmail } = req.body; 
  const id = req.params.id;

  const filter = { _id: new ObjectId(id) };
  const updateDoc = {
    $set: {
      agentEmail: agentEmail,

    },
  };

  const result = await applicationCollection.updateOne(filter, updateDoc);
  res.send(result);
});



app.patch('/reject-application/:id', async (req, res) => {
  const { id } = req.params;
  const { feedback } = req.body;
  const result = await applicationCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: { status: 'Rejected', rejectionFeedback: feedback } }
  );
  res.send(result);
});


app.get('/applications/assigned/:email', async (req, res) => {
  const agentEmail = req.params.email;
  const assignedApps = await applicationCollection
    .find({ agentEmail })
    .toArray(); 
  res.send(assignedApps);
});

app.patch('/applications/status/:id', async (req, res) => {
  const { status } = req.body;
  const { id } = req.params;

  const application = await applicationCollection.findOne({ _id: new ObjectId(id) });

  await applicationCollection.updateOne(
    { _id: new ObjectId(application.policyId)},
    { $set: { status } }
  );

  if (status === 'Approved' && application?.policyId) {
    await db.collection('policies').updateOne(
      { _id: new ObjectId(application.policyId) },
       [
    {
      $set: {
        purchaseCount: {
          $add: [{ $toInt: "$purchaseCount" }, 1]
        }
      }
    }
  ]
    );
  }

  res.send({ message: 'Status updated' });
});






app.post('/agentRequest',async(req,res)=>{
   
    const agents =req.body;
    const result=await agentCollections.insertOne(agents);
    res.send(result);

})
app.get('/agentRequest',async(req,res)=>{

    const role=req.query.role;

    if(role ==="admin"){
    const result=await agentCollections.find().toArray();
    res.send(result)
    }
    else {
    res.status(403).send({ message: 'Unauthorized' });
  }
   
})
app.get('/agentRequestByEmail/:email', async (req, res) => {
  const email = req.params.email;
  const result = await agentCollections.findOne({ email });
  res.send(result);
});


app.patch('/agentRequest/approve/:email', async (req, res) => {
  const email = req.params.email;
  const agentData = await agentCollections.findOne({ email });

  if (!agentData) {
    return res.status(404).send({ message: 'Agent request not found' });
  }

  
  const filter = { email };
  const updateRequest = {
    $set: {
      role: 'agent',
      experience: agentData.experience || '',
      specialties: agentData.specialties || '',
      photoURL: agentData.photo || '',
      status:"approved"
    }
  };

  const result = await usersCollections.updateOne(filter, updateRequest);
  res.send(result);
});








 app.patch('/agentRequest/demote/:email',async(req,res)=>{
     const email=req.params.email;
     const filter={email};
     const updateRequest={
        $set: {
            role:'customer'
        }
     }

     const result =await usersCollections.updateOne(filter,updateRequest)
     res.send(result)
 })
 app.patch('/agentRequest/reject/:email', async (req, res) => {
  const email = req.params.email;
  const { feedback } = req.body;

  const result = await agentCollections.updateOne(
    { email },
    {
      $set: {
        status: 'Rejected',
        rejectionFeedback: feedback,
      },
    }
  );

  res.send(result);
});

// app.delete('/agentRequest/:email',async(req,res)=>{
//     const email=req.params.email;
//     const filter={email};
//     const result =await agentCollections.deleteOne(filter);
//     res.send(result)
// })

app.get('/agents',async(req,res)=>{
   const result=await usersCollections.find({role:'agent'}).toArray();
   res.send(result)
})


app.post('/blogs',async(req,res)=>{
   const blogs=req.body;
   const result= await blogCollections.insertOne(blogs);
   res.send(result)
})
app.get('/blogs',async(req,res)=>{
  const result=await blogCollections.find().toArray()
  res.send(result)
})
app.get('/latestBlogs', async (req, res) => {
  const limit = parseInt(req.query.limit) || 4;
  const latestBlogs = await blogCollections
    .find({})
    .sort({ publishDate: -1 }) 
    .limit(limit)
    .toArray();
  res.send(latestBlogs);
});


app.get('/blogsByEmail', async (req, res) => {
  const email = req.query.email;
  const role = req.query.role;

  if (!email || !role) {
    return res.status(400).json({ error: 'Email and role are required' });
  }

  if (role === 'agent') {
    const result = await blogCollections.find({ authorEmail: email }).toArray();
    return res.send(result);
  }

  if (role === 'admin') {
    const result = await blogCollections.find().toArray();
    return res.send(result);
  }

  return res.status(403).json({ error: 'Unauthorized role' });
});
  


app.get('/blogs/:id',async(req,res)=>{
  const id=req.params.id;
  const filter={
  _id:new ObjectId(id)
  }
  const result=await blogCollections.findOne(filter);
  res.send(result)

})
app.patch('/blogs/:id',async(req,res)=>{
  const id=req.params.id;
  const filter={
  _id:new ObjectId(id)
  }
  const updateVisit ={
    $inc: {
    totalVisitCount: 1
  }
  }
  const result=await blogCollections.updateOne(filter,updateVisit);
  res.send(result)

})
app.patch('/blogs/edit/:id',async(req,res)=>{
   const id=req.params.id;
  const filter={ _id:new ObjectId(id) }
  const updatedData=req.body;
  const updatedDoc={
    $set:{
      ...updatedData
    }
  
  }
  const result =await blogCollections.updateOne(filter,updatedDoc);
  res.send(result)
})
app.delete('/blogs/:id',async(req,res)=>{
             const id=req.params.id;
             const filter={ _id:new ObjectId(id) }
             const result=await blogCollections.deleteOne(filter);
             res.send(result)
})

app.post('/reviews',async(req,res)=>{
  const reviews=req.body;
  const result=await reviewsCollection.insertOne(reviews);
  res.send(result)
})
app.get('/reviews',async(req,res)=>{

   const limit = parseInt(req.query.limit) || 5;
  const result = await reviewsCollection
    .find({})
    .sort({ publishDate: -1 }) 
    .limit(limit)
    .toArray();
  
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

app.listen(port,()=>{
    console.log(`server is running at ${port}`)
})