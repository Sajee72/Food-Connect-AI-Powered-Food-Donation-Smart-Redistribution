const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const http = require('http'); 
const { Server } = require('socket.io'); 
const axios = require('axios'); 

// =======================================================================
// 1. APP CONFIGURATION & SETUP
// =======================================================================

const app = express();
const PORT = 3000;

// ⚠️ YOUR GOOGLE GEMINI API KEY (From your snippet)
const GEMINI_API_KEY = "AIzaSyDulCEC3MAEEHAOrLqCudT0Q_L_Nw5F9bw"; 
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent";

// YOUR MONGODB CONNECTION STRING
const MONGO_URI = "mongodb://rsajee023_db_user:fJGiutGMzeWNBIsU@ac-rjzmmp2-shard-00-00.anxbu1w.mongodb.net:27017,ac-rjzmmp2-shard-00-01.anxbu1w.mongodb.net:27017,ac-rjzmmp2-shard-00-02.anxbu1w.mongodb.net:27017/?ssl=true&replicaSet=atlas-9fzn7w-shard-0&authSource=admin&retryWrites=true&w=majority&appName=Cluster0";

// --- Middleware ---
app.use(cors());
app.use(express.json({ limit: '50mb' })); // Increased limit for image uploads

// --- Real-time Socket Setup ---
const server = http.createServer(app);
const io = new Server(server, { 
    cors: { origin: "*" } 
});

io.on('connection', (socket) => {
    console.log('🔗 Client Connected:', socket.id);
});

// --- Database Connection ---
mongoose.connect(MONGO_URI)
    .then(() => console.log("✅ Database Connected Successfully"))
    .catch(e => console.error("❌ Database Connection Error:", e));


// =======================================================================
// 2. DATABASE MODELS
// =======================================================================

// --- User Model ---
const UserSchema = new mongoose.Schema({
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    mobile: { type: String, required: true },
    email: { type: String, unique: true, required: true },
    password: { type: String, required: true },
    role: { type: String, required: true }, 
    ngoId: { type: String, default: "" },   
    profileImage: { type: String, default: null },
    createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', UserSchema);

// --- Donation Model ---
const DonationSchema = new mongoose.Schema({
    category: String,
    foodItems: String,        
    
    // AI Analysis Data
    quality: String,          
    freshness: String,        
    good_percent: String,
    bad_percent: String,
    description: String,
    explanation: String, 
    
    // Logistics
    location: String,
    availableTime: String,
    image: String,            
    postedBy: String, 
    restaurantName: String,     
    
    // Status Tracking
    status: { type: String, default: 'Pending' }, 
    collectedBy: { type: String, default: null }, 
    collectionTime: String,
    rating: { type: Number, default: 0 },
    
    createdAt: { type: Date, default: Date.now }
});
const Donation = mongoose.model('Donation', DonationSchema);

// --- Bug Report Model ---
const BugSchema = new mongoose.Schema({
    userEmail: String,
    issue: String,
    screenshot: String,
    createdAt: { type: Date, default: Date.now }
});
const Bug = mongoose.model('Bug', BugSchema);


// =======================================================================
// 3. API ROUTES
// =======================================================================

// --- Register ---
app.post('/register', async (req, res) => {
    try {
        const { email, password, firstName, lastName, role, ngoId, mobile, ...data } = req.body;
        
        if (!firstName || !lastName || !email || !password || !mobile) {
            return res.status(400).json({ message: "All fields are required" });
        }
        if (await User.findOne({ email })) {
            return res.status(400).json({ message: "Email already taken" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        
        const newUser = new User({ 
            ...data, 
            firstName, 
            lastName, 
            mobile, 
            role, 
            ngoId: role === 'ngo' ? ngoId : "", 
            email, 
            password: hashedPassword 
        });
        
        await newUser.save();
        res.json({ message: "Registration Successful" });
    } catch (e) {
        console.error("Register Error:", e);
        res.status(500).json({ message: "Server Error" });
    }
});

// --- Login ---
app.post('/login', async (req, res) => {
    try {
        const { identifier, password, role } = req.body;
        const user = await User.findOne({ 
            $or: [{ email: identifier }, { mobile: identifier }], 
            role: role 
        });

        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(400).json({ message: "Invalid Credentials" });
        }
        res.json({ user });
    } catch (e) {
        console.error("Login Error:", e);
        res.status(500).json({ message: "Server Error" });
    }
});

// --- Update Profile ---
app.post('/update-profile', async (req, res) => {
    try {
        const { email, ...updates } = req.body;
        const user = await User.findOneAndUpdate({ email }, updates, { new: true });
        res.json({ user });
    } catch (e) {
        res.status(500).json({ message: "Update Failed" });
    }
});

// --- Report Bug ---
app.post('/report-bug', async (req, res) => {
    try {
        const bug = new Bug(req.body);
        await bug.save();
        res.json({ message: "Bug Reported Successfully" });
    } catch (e) {
        res.status(500).json({ message: "Error Reporting Bug" });
    }
});

// --- Chatbot Route (STRICT AI GUARDRAILS) ---
app.post('/chat', async (req, res) => {
    try {
        const { message } = req.body;
        
        // 🔹 STRICT SYSTEM INSTRUCTION
        const prompt = `
        SYSTEM INSTRUCTION:
        You are the dedicated AI Support Assistant for the 'Food Connect' mobile application.
        
        YOUR ROLE:
        - Help Restaurants post food donations.
        - Help NGOs find and collect food.
        - Explain AI Camera and Quality Check features.
        - Assist with Login, Registration, and App Settings.

        STRICT RULES:
        1. If the user asks about the app, food, donation, or hunger relief, answer helpfully.
        2. GUARDRAIL: If the user asks about General Knowledge, Sports, Math, Politics, Movies, Coding unrelated to this app, or ANYTHING else, you MUST refuse.
        
        REFUSAL MESSAGE:
        "I am sorry, but I can only assist with Food Connect related queries."

        User Query: "${message}"
        `;
        
        const r = await axios.post(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
            contents: [{ parts: [{ text: prompt }] }]
        });
        
        const reply = r.data.candidates[0].content.parts[0].text;
        res.json({ reply });
    } catch (e) {
        console.error("Chatbot Error:", e);
        res.json({ reply: "I'm currently offline. Please check your internet connection." });
    }
});

// --- AI Image Analysis ---
app.post('/analyze-image', async (req, res) => {
    try {
        const { image } = req.body;
        const cleanImage = image.replace(/^data:image\/\w+;base64,/, "");
        
        const prompt = `Analyze this food image. Return ONLY valid JSON (no markdown):
        { 
            "quality": "Excellent/Good/Bad", 
            "freshness": "XX%", 
            "good_percent": "XX%", 
            "bad_percent": "XX%", 
            "description": "Short 1 sentence summary",
            "explanation": "Short sentence ONLY explaining the quality and the breakdown. Do NOT describe what the food is."
        }`;
        
        const r = await axios.post(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
            contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: "image/jpeg", data: cleanImage } }] }]
        });
        
        let text = r.data.candidates[0].content.parts[0].text;
        text = text.replace(/```json/g, '').replace(/```/g, '').trim();
        
        res.json(JSON.parse(text));
    } catch (e) { 
        console.error("AI Analysis Error:", e);
        res.json({ 
            quality: "Verified", 
            freshness: "Unknown", 
            good_percent: "N/A", 
            bad_percent: "N/A", 
            description: "Manual check required.",
            explanation: "AI service unavailable."
        }); 
    }
});

// --- Donation Routes ---
app.post('/donate', async (req, res) => {
    try {
        const donation = new Donation(req.body);
        await donation.save();
        io.emit('refresh', { type: 'new' }); 
        res.json({ message: "Donation Posted" });
    } catch (e) {
        res.status(500).json({ message: "Error Posting Donation" });
    }
});

app.get('/donations', async (req, res) => {
    try {
        const data = await Donation.find().sort({ createdAt: -1 }).limit(20);
        res.json(data);
    } catch (e) {
        res.status(500).json({ message: "Error Fetching Donations" });
    }
});

app.post('/accept-order', async (req, res) => {
    try {
        const { id, ngoEmail, time } = req.body;
        await Donation.findByIdAndUpdate(id, { 
            status: 'Accepted', 
            collectedBy: ngoEmail, 
            collectionTime: time 
        });
        io.emit('refresh', { type: 'update' });
        res.json({ message: "Accepted" });
    } catch (e) {
        res.status(500).json({ message: "Error Accepting Order" });
    }
});

app.post('/collect-order', async (req, res) => {
    try {
        const { id, rating } = req.body;
        await Donation.findByIdAndUpdate(id, { 
            status: 'Collected', 
            rating: rating 
        });
        io.emit('refresh', { type: 'update' });
        res.json({ message: "Collected" });
    } catch (e) {
        res.status(500).json({ message: "Error Collecting Order" });
    }
});

// --- Start Server ---
server.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
});