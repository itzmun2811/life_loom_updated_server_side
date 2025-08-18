const dotenv=require('dotenv');
dotenv.config();
const express=require('express');
const cors=require('cors');

const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const jwt =require('jsonwebtoken')
const stripe = require('stripe')(process.env.PAYMENT_GATEWAY_KEY); 
const app =express();
const port=process.env.PORT || 3000;


app.use(
  cors({
    origin: [
      "http://localhost:3000",
     "https://life-loom-secure-insurance-platform.netlify.app"
    ]
  
  })
);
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
  const authHeader = req?.headers?.authorization;
  if (!authHeader) return res.status(401).send({ message: 'Unauthorized' });

  const token =req?.headers?.authorization?.split(' ')[1];
  if(!token){
    return res.status(401).send({message:"unauthorized access!!"})
  }
  jwt.verify(token,process.env.JWT_SECRET_KEY,(err,decoded)=>{
    if(err){
      console.log(err)
      return res.status(403).send({message:"forbidden access"})
    }
   
    console.log(decoded); 
    req.tokenEmail = decoded.email;
    req.user=decoded
    next()

   
  }

)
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
app.post('/jwt', async (req, res) => {
  const { email } = req.body;

  try {
    const user = await usersCollections.findOne({ email }); 

    if (!user) {
      return res.status(404).send({ message: 'User not found' });
    }

    const token = jwt.sign(
      {
        email: user.email,
        role: user.role, 
      },
      process.env.JWT_SECRET_KEY,
      {
        expiresIn: '7d',
      }
    );

    res.send({ token, message: 'JWT created successfully' });
  } catch (error) {
    console.error('JWT creation error:', error);
    res.status(500).send({ message: 'Server error' });
  }
});

const verifyAdmin = (req, res, next) => {

  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).send({ message: 'Forbidden: Admins only' });
  }

  next();
};




const verifyAgent = (req, res, next) => {
  const { role } = req.user;

  if (role !== 'agent') {
    return res.status(403).send({ message: 'Forbidden: Agents only' });
  }

  next();
};


const verifyAdminOrAgent = (req, res, next) => {
  const { role } = req.user;

  if (role === 'admin' || role === 'agent') {
    return next();
  }

  return res.status(403).send({ message: 'Forbidden: Admin or Agent only' });
};




app.get('/user-info', verifyJWT, async (req, res) => {
  const email = req.user.email;

  const user = await usersCollections.findOne({ email });

  if (!user) return res.status(404).send({ message: 'User not found' });

  res.send({
    email: user.email, 
    role: user.role,
  });
});

app.post('/allPolicies',verifyJWT,verifyAdmin,async(req,res)=>{
    const policy =req.body;
    const result=await policyCollection.insertOne(policy);
    res.send(result)
  })

  
app.get('/getAllPolicy', async (req, res) => {
  const search = req.query.search || '';
  const category = req.query.category || '';
  const page = parseInt(req.query.page) || 1;
  const sort = req.query.sort || ''; 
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

  let sortOption = {};
  if (sort === 'priceAsc') sortOption = { premiumRate: 1 };
  else if (sort === 'priceDesc') sortOption = { premiumRate: -1 };

  const total = await policyCollection.countDocuments(query);
  const policies = await policyCollection
    .find(query)
    .sort(sortOption) 
    .skip(skip)
    .limit(limit)
    .toArray();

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


app.get('/allPolicyByAdmin',verifyJWT,verifyAdmin, async (req, res) => {
  const tokenEmail = req.tokenEmail;  
  console.log("token",tokenEmail)  
  const queryEmail = req.query.email; 
  console.log("query",queryEmail)       

  if (!tokenEmail || !queryEmail) {
    return res.status(400).json({ error: 'Email is required' });
  }


  if (tokenEmail !== queryEmail) {
    return res.status(403).json({ error: 'Forbidden: Email mismatch' });
  }


  const user = await usersCollections.findOne({ email: queryEmail });
  console.log(user)

  if (!user || user.role !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Admins only.' });
  }


  const policies = await policyCollection.find().toArray();
  res.send(policies);
});

app.put('/policy/:id',verifyJWT,verifyAdmin, async (req, res) => {
  
    const id = req.params.id;
    const updateData = req.body;
   const result = await policyCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );

    res.send(result);
  
});


app.delete('/policy/:id',verifyJWT,verifyAdmin, async (req, res) => {

    const id = req.params.id;
   const result = await policyCollection.deleteOne({ _id: new ObjectId(id) });
  res.send(result)
   

});

app.get('/transactions',verifyJWT,verifyAdmin, async (req, res) => {
  try {
    const applications = await applicationCollection.find({
      paymentStatus: 'paid',
      status: 'Approved',
      transactionId: { $exists: true },
    }).toArray();

    const transactions = applications.map((app) => ({
      _id: app._id,
      transactionId: app.transactionId,
      customerEmail: app.email,
      policyName: app.name,
      amount: app.monthlyPremium || app.annualPremium || 0,
      date: new Date(app.paidAt),
      status: 'Success',
    }));

    res.json(transactions);
  } catch (error) {
    console.error('Error fetching transactions:', error);
    res.status(500).json({ message: 'Failed to fetch transactions' });
  }
});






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

    
app.get('/users',verifyJWT,verifyAdmin,async(req,res)=>{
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

app.patch('/users/:email',verifyJWT, async (req, res) => {
  const { email } = req.params;
  const { displayName, photoURL } = req.body;

  const updatedDoc={
        $set: {
          displayName,
          photoURL,
        },
      }
const updatedUser = await usersCollections.updateOne(
      { email },
      updatedDoc
    
    );
    res.send(updatedUser)

  

});


app.patch('/users/promote/:id',verifyJWT,verifyAdmin,async(req,res)=>{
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
app.patch('/users/demote/:id',verifyJWT,verifyAdmin,async(req,res)=>{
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
app.get('/myPolicies',verifyJWT,async(req,res)=>{
    const email=req.query.email;
    if (!email) {
      return res.status(400).send({ message: 'Email is required' });
    }
    const query = { email } ;
    const result=await applicationCollection.find(query).toArray();
    res.send(result)
})
app.get('/claimPolicy',verifyJWT, async (req, res) => {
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
 app.post('/allPolicyClaim',verifyJWT,async(req,res)=>{
   const claimPolicy=req.body;
   const result =await claimPolicyCollection.insertOne(claimPolicy);
   res.send(result)
 })
 
app.get('/policyClaims',verifyJWT,verifyAgent, async (req, res) => {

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
app.get('/policyClaimsByUser',verifyJWT, async (req, res) => {
  const email = req.query.email;
  const result = await claimPolicyCollection.find({ email }).toArray();
  res.send(result);
});
app.patch('/policyClaims/:id',verifyJWT,verifyAgent,async(req,res)=>{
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
 
app.get('/allApplication',verifyJWT,verifyAdmin,async(req,res)=>{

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
app.patch('/policy-paid/:id',verifyJWT, async (req, res) => {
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





app.post('/create-payment-intent',verifyJWT, async (req, res) => {
  const { amount } = req.body;

  try {
    if (!amount || isNaN(amount)) {
      return res.status(400).send({ error: 'Invalid amount' });
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100), // amount in cents
      currency: 'usd',
      payment_method_types: ['card'],
    });

    res.send({
      clientSecret: paymentIntent.client_secret,
    });
  } catch (err) {
    console.error('Stripe error:', err.message);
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





app.patch('/assign-agent/:id',verifyJWT,verifyAdmin, async (req, res) => {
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



app.patch('/reject-application/:id',verifyJWT,verifyAdmin, async (req, res) => {
  const { id } = req.params;
  const { feedback } = req.body;
  const result = await applicationCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: { status: 'Rejected', rejectionFeedback: feedback } }
  );
  res.send(result);
});


app.get('/applications/assigned/:email',verifyJWT,verifyAgent, async (req, res) => {
  const agentEmail = req.params.email;
  const assignedApps = await applicationCollection
    .find({ agentEmail })
    .toArray(); 
  res.send(assignedApps);
});

app.patch('/applications/status/:id',verifyJWT,verifyAgent, async (req, res) => {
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


app.post('/agentRequest',verifyJWT,async(req,res)=>{
   
    const agents =req.body;
    const result=await agentCollections.insertOne(agents);
    res.send(result);

})
app.get('/agentRequest',verifyJWT,verifyAdmin,async(req,res)=>{

    const role=req.query.role;

    if(role ==="admin"){
    const result=await agentCollections.find().toArray();
    res.send(result)
    }
    else {
    res.status(403).send({ message: 'Unauthorized' });
  }
   
})
app.get('/agentRequestByEmail/:email',verifyJWT,verifyAgent, async (req, res) => {
  const email = req.params.email;
  const result = await agentCollections.findOne({ email });
  res.send(result);
});

app.patch('/agentRequest/approve/:email', verifyJWT, verifyAdmin, async (req, res) => {
  const email = req.params.email;

  const agentData = await agentCollections.findOne({ email });
  if (!agentData) {
    return res.status(404).send({ message: 'Agent request not found' });
  }

  const filter = { email };

  // ✅ Update agentCollections: status -> 'approved'
  const updateAgentRequest = {
    $set: {
      status: 'approved',
    },
  };

  // ✅ Update usersCollections: role -> 'agent', with agent profile data
  const updateUser = {
    $set: {
      role: 'agent',
      experience: agentData.experience || '',
      specialties: agentData.specialties || '',
      photoURL: agentData.photo || '',
    },
  };

  // Perform both updates
  const agentResult = await agentCollections.updateOne(filter, updateAgentRequest);
  const userResult = await usersCollections.updateOne(filter, updateUser);

  res.send({
    message: 'Agent approved successfully',
    agentModified: agentResult.modifiedCount,
    userModified: userResult.modifiedCount,
  });
});


app.patch('/agentRequest/demote/:email',verifyJWT,verifyAdmin,async(req,res)=>{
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
 app.patch('/agentRequest/reject/:email',verifyJWT,verifyAdmin, async (req, res) => {
  const email = req.params.email;
  const { feedback,status } = req.body;

  const result = await agentCollections.updateOne(
    { email },
    {
      $set: {
        status: status,
        rejectionFeedback: feedback,
      },
    }
  );

  res.send(result);
});


 app.get('/agentsThree',async(req,res)=>{
  const result= await usersCollections.find({ role: 'agent' }) 
      .limit(3)
      .toArray();
      res.send(result)
 })
 app.get('/rejectionFeedback/:email', verifyJWT, async (req, res) => {
  const email = req.params.email;


    const userRequestToAgent = await agentCollections.findOne({ email });

   
 res.send(userRequestToAgent)

});


app.get('/agents',verifyJWT,verifyAdmin,async(req,res)=>{
   const result=await usersCollections.find({role:'agent'}).toArray();
   res.send(result)
})


app.post('/blogs',verifyJWT,verifyAdminOrAgent,async(req,res)=>{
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


app.get('/blogsByEmail',verifyJWT,verifyAdminOrAgent, async (req, res) => {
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
app.patch('/blogs/edit/:id', verifyJWT, verifyAdminOrAgent, async (req, res) => {
  const id = req.params.id;
  const { email, role } = req.user; // ✅ Using decoded info from JWT
  const updatedData = req.body;

  try {
    const blog = await blogCollections.findOne({ _id: new ObjectId(id) });

    if (!blog) {
      return res.status(404).send({ message: 'Blog not found' });
    }

    // Admin can edit any blog
    if (role === 'admin') {
      const result = await blogCollections.updateOne(
        { _id: new ObjectId(id) },
        { $set: { ...updatedData } }
      );
      return res.send(result);
    }

    // Agent can only edit their own blogs
    if (role === 'agent') {
      if (blog.authorEmail !== email) {
        return res.status(403).send({ message: 'Forbidden: You can only edit your own blogs' });
      }

      const result = await blogCollections.updateOne(
        { _id: new ObjectId(id) },
        { $set: { ...updatedData } }
      );
      return res.send(result);
    }

    // Any other role
    return res.status(403).send({ message: 'Forbidden: Only admin or agent can edit blogs' });

  } catch (error) {
    console.error('❌ Blog edit error:', error);
    res.status(500).send({ message: 'Internal server error' });
  }
});


app.delete('/blogs/:id', verifyJWT, verifyAdminOrAgent, async (req, res) => {
  const blogId = req.params.id;
  const userEmail = req.user.email;  
  const userRole = req.user.role;    

  try {
    const blog = await blogCollections.findOne({ _id: new ObjectId(blogId) });

    if (!blog) {
      return res.status(404).send({ error: 'Blog not found' });
    }

    // Admin can delete any blog
    if (userRole === 'admin') {
      const result = await blogCollections.deleteOne({ _id: new ObjectId(blogId) });
      return res.send(result);
    }

    // Agent can only delete their own blog
    if (userRole === 'agent') {
      if (blog.authorEmail !== userEmail) {
        return res.status(403).send({ error: 'Forbidden: You can only delete your own blogs' });
      }

      const result = await blogCollections.deleteOne({ _id: new ObjectId(blogId) });
      return res.send(result);
    }

    return res.status(403).send({ error: 'Forbidden: Insufficient permissions' });

  } catch (error) {
    console.error('❌ Blog delete error:', error);
    res.status(500).send({ error: 'Internal server error' });
  }
});




app.post('/reviews',verifyJWT,async(req,res)=>{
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
app.get("/dashboard-overview", async (req, res) => {
  try {
    const totalUsers = await usersCollections.countDocuments({ role: "customer" });
    const totalPolicies = await policyCollection.countDocuments();
    const totalClaims = await claimPolicyCollection.countDocuments();
    const totalAgents = await agentCollections.countDocuments({ status: "approved" });

  
    const policyDistribution = await policyCollection.aggregate([
      { $group: { _id: "$category", value: { $sum: "$purchaseCount" } } },
      { $project: { name: "$_id", value: 1, _id: 0 } }
    ]).toArray();

    
    const claimsPerMonth = await claimPolicyCollection.aggregate([
      {
        $group: {
          _id: { $month: "$submitted_At" },
          claims: { $sum: 1 }
        }
      },
      { $project: { month: "$_id", claims: 1, _id: 0 } },
      { $sort: { month: 1 } }
    ]).toArray();

    res.json({
      stats: { totalUsers, totalPolicies, totalClaims, totalAgents },
      policyDistribution,
      claimsPerMonth,
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});
app.get('/customer-dashboard', verifyJWT, async (req, res) => {
  try {
    const userEmail = req.user?.email;
    if (!userEmail) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    // My Policy & Claim Count
    const myPoliciesCount = await applicationCollection.countDocuments({ email: userEmail });
    const myClaimsCount = await claimPolicyCollection.countDocuments({ email: userEmail });

    // Policy Distribution (policy name wise)
    const policyDistribution = await applicationCollection.aggregate([
      { $match: { email: userEmail } },
      {
        $group: {
          _id: "$name",       // application e 'name' = policy name
          value: { $sum: 1 }
        }
      },
      { $project: { name: "$_id", value: 1, _id: 0 } }
    ]).toArray();

    // Claims per month (using created_at)
    const claimsPerMonth = await claimPolicyCollection.aggregate([
      { $match: { email: userEmail } },
      {
        $group: {
          _id: { $month: "$created_at" },
          claims: { $sum: 1 }
        }
      },
      { $project: { month: "$_id", claims: 1, _id: 0 } },
      { $sort: { month: 1 } }
    ]).toArray();

    res.json({
      myPolicies: myPoliciesCount,
      myClaims: myClaimsCount,
      policyDistribution,
      claimsPerMonth
    });

  } catch (err) {
    console.error("Error in /customer-dashboard:", err);
    res.status(500).json({ message: "Server error" });
  }
});



    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();
    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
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
    // console.log(`server is running at ${port}`)
})