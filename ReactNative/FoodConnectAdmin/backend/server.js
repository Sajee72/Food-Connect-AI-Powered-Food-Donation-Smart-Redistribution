const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const { exec } = require('child_process');

const app = express();

app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));
app.use(cors());

// ==================================================================
// ⚠️ CRITICAL SETTING: WHERE IS YOUR DATA?
// ==================================================================
// If your Mobile App uses a Cloud Database (Atlas), PASTE THAT LINK HERE.
// Example: "mongodb+srv://user:pass@cluster0.mongodb.net/foodconnect"
// Current: Local Laptop Database
const MONGO_URI = 'mongodb://127.0.0.1:27017/foodconnect'; 
// ==================================================================

mongoose.connect(MONGO_URI)
  .then(async () => {
    console.log("\n✅ CONNECTED TO DATABASE");
    console.log(`   Target: ${MONGO_URI.includes('127.0.0.1') ? 'Local Laptop' : 'Cloud Database'}`);

    // DIAGNOSTIC: Count Data
    const userCount = await mongoose.connection.collection('users').countDocuments();
    const donationCount = await mongoose.connection.collection('donations').countDocuments();
    
    console.log("-------------------------------------");
    console.log(`📊 LIVE DATA STATUS:`);
    console.log(`   👤 Users Found:     ${userCount}`);
    console.log(`   🍲 Posts Found:     ${donationCount}`);
    console.log("-------------------------------------");

    if (userCount === 0) {
      console.log("⚠️  STILL 0 USERS? You are likely connected to the wrong database.");
      console.log("👉  Go to your Mobile App code, copy the 'mongodb+srv://...' link,");
      console.log("    and paste it into Line 15 of this file.");
    }

    // Auto-Fix Index Crash
    try { await mongoose.connection.collection('contents').dropIndex('page_1'); } catch (e) {}

    // Ensure Admin Exists
    const Admin = mongoose.model('Admin');
    if (!await Admin.findOne({ email: 'admin@foodconnect.com' })) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await new Admin({ 
        name: 'Super Admin', email: 'admin@foodconnect.com', password: hashedPassword, role: 'super_admin' 
      }).save();
      console.log("🔐 Admin Account Created: admin@foodconnect.com / admin123");
    }
  })
  .catch(err => console.error("❌ DB ERROR:", err));

// --- SCHEMAS (Flexible to read any data) ---
const adminSchema = new mongoose.Schema({ name: String, email: String, password: String, role: String });
const flexibleSchema = new mongoose.Schema({}, { strict: false });

const Admin = mongoose.model('Admin', adminSchema);
const User = mongoose.model('User', flexibleSchema, 'users');
const Donation = mongoose.model('Donation', flexibleSchema, 'donations');
const Report = mongoose.model('Report', flexibleSchema, 'reports');
const Feedback = mongoose.model('Feedback', flexibleSchema, 'feedbacks');
const Notification = mongoose.model('Notification', flexibleSchema, 'notifications');
const Content = mongoose.model('Content', flexibleSchema, 'contents');
const Setting = mongoose.model('Setting', flexibleSchema, 'settings');

// --- ROUTES ---
app.post('/api/admin/login', async (req, res) => {
  const { email, password } = req.body;
  const admin = await Admin.findOne({ email });
  if (admin && await bcrypt.compare(password, admin.password)) {
    res.json({ success: true, name: admin.name });
  } else {
    res.status(401).json({ error: "Invalid credentials" });
  }
});

app.get('/api/admin/analytics', async (req, res) => {
  try {
    const users = await User.find({});
    const donations = await Donation.find({});
    
    let totalSaved = 0;
    donations.forEach(d => {
      const val = parseFloat(d.quantity || d.amount || 5);
      if (d.status !== 'Rejected') totalSaved += val;
    });

    res.json({
      users: [{ _id: 'total', count: users.length }],
      donations: [{ _id: 'total', count: donations.length }],
      totalFoodSaved: Math.round(totalSaved),
      totalPosts: donations.length,
      trendData: []
    });
  } catch (e) { res.status(500).json({ error: "Analytics Error" }); }
});

// Standard CRUD
const crud = (Model) => ({
  get: async (req, res) => res.json(await Model.find().sort({_id: -1})),
  post: async (req, res) => { await new Model(req.body).save(); res.json({success: true}); },
  put: async (req, res) => { await Model.findByIdAndUpdate(req.params.id, req.body); res.json({success: true}); },
  del: async (req, res) => { await Model.findByIdAndDelete(req.params.id); res.json({success: true}); }
});

app.get('/api/admin/users', crud(User).get);
app.put('/api/admin/users/:id/:action', async (req, res) => {
  const update = req.params.action === 'verify' ? { isVerified: req.body.isVerified } : { status: req.body.status };
  await User.findByIdAndUpdate(req.params.id, update);
  res.json({ success: true });
});

app.get('/api/admin/posts', crud(Donation).get);
app.put('/api/admin/posts/:id/status', async (req, res) => {
  await Donation.findByIdAndUpdate(req.params.id, { status: req.body.status });
  res.json({ success: true });
});
app.delete('/api/admin/posts/:id', crud(Donation).del);

app.get('/api/admin/reports', crud(Report).get);
app.get('/api/admin/feedback', crud(Feedback).get);
app.get('/api/admin/notifications', crud(Notification).get);
app.post('/api/admin/notifications', crud(Notification).post);
app.get('/api/admin/content', crud(Content).get);
app.post('/api/admin/content', async (req, res) => {
  await Content.findOneAndUpdate({ section: req.body.section }, req.body, { upsert: true });
  res.json({ success: true });
});
app.get('/api/admin/settings', crud(Setting).get);

// --- STARTUP (With Auto-Fix for Port 5000) ---
const PORT = 5000;
function startServer() {
  const server = app.listen(PORT, '0.0.0.0', () => console.log(`🚀 Server Running on Port ${PORT}`));
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      console.log(`⚠️ Port ${PORT} busy. Killing old process...`);
      exec(`npx kill-port ${PORT}`, () => setTimeout(startServer, 1000));
    }
  });
}
startServer();