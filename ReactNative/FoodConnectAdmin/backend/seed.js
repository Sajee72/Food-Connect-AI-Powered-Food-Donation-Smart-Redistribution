const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const MONGO_URI = 'mongodb://127.0.0.1:27017/foodconnect';

// Schemas
const userSchema = new mongoose.Schema({}, { strict: false });
const donationSchema = new mongoose.Schema({}, { strict: false });
const User = mongoose.model('User', userSchema, 'users');
const Donation = mongoose.model('Donation', donationSchema, 'donations');

mongoose.connect(MONGO_URI).then(async () => {
  console.log("🌱 SEEDING DATABASE...");

  // 1. Clear old data
  await User.deleteMany({});
  await Donation.deleteMany({});

  // 2. Create Users
  const users = [
    { firstName: 'KFC', lastName: 'Grill', email: 'kfc@test.com', role: 'restaurant', isVerified: true, status: 'active', mobile: '1234567890' },
    { firstName: 'Burger', lastName: 'King', email: 'bk@test.com', role: 'restaurant', isVerified: true, status: 'active', mobile: '0987654321' },
    { firstName: 'Helping', lastName: 'Hands', email: 'ngo@test.com', role: 'ngo', isVerified: true, status: 'active', mobile: '1122334455' }
  ];
  await User.insertMany(users);
  console.log("✅ Created 3 Users");

  // 3. Create Donations (Posts)
  const donations = [
    { 
      foodItems: 'Grilled Chicken Buckets', category: 'Non-Veg', quantity: '15kg', 
      restaurantName: 'KFC Grill', status: 'Pending', availableTime: '2 Hours', 
      image: '', postedBy: 'kfc@test.com', createdAt: new Date() 
    },
    { 
      foodItems: 'Veggie Burgers', category: 'Veg', quantity: '50 packets', 
      restaurantName: 'Burger King', status: 'Approved', availableTime: '4 Hours', 
      image: '', postedBy: 'bk@test.com', createdAt: new Date() 
    },
    { 
      foodItems: 'Rice & Curry', category: 'Veg', quantity: '10kg', 
      restaurantName: 'City Hotel', status: 'Collected', availableTime: '1 Hour', 
      image: '', postedBy: 'city@test.com', createdAt: new Date() 
    }
  ];
  await Donation.insertMany(donations);
  console.log("✅ Created 3 Food Posts");

  console.log("🎉 DATABASE POPULATED! You can now run the server.");
  process.exit();
});