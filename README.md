# 🎓 Campus Platform - Complete Student Resource Management System

A comprehensive web-based platform for campus resource management with advanced features including role-based access control, waitlist management using heap algorithms, budget request workflows, and analytics with RFM analysis.

## 🚀 Features

### **Core Functionality**
- **🔐 Authentication System** - Firebase Auth with automatic role assignment
- **🏢 Resource Management** - View, book, and manage campus resources
- **📅 Booking System** - Conflict detection and time slot management
- **📋 Waitlist Management** - Advanced priority queue using heap algorithms
- **💰 Budget Requests** - Club head submission and staff approval workflow
- **👨‍💼 Staff Dashboard** - Administrative control and review system
- **📊 Analytics & RFM** - User segmentation and engagement analytics

### **Advanced Features**
- **🔄 Real-time Updates** - Live data synchronization using Firebase
- **🎯 Role-based Access** - Student, Club Head, and Staff permissions
- **📈 Scheduled Analytics** - Daily RFM analysis and platform metrics
- **🔍 Audit Logging** - Complete activity tracking and compliance
- **📱 Responsive Design** - Works on desktop and mobile devices

## 📁 Project Structure

```
SRM/
├── index.html              # Main application interface
├── firebase-config.js      # Firebase configuration and initialization
├── auth.js                 # Authentication management
├── app.js                  # Core application logic
├── populate-data.html      # Data population and setup tool
├── production-testing.html # Comprehensive testing guide
├── functions/
│   ├── index.js           # Firebase Functions (backend logic)
│   └── package.json       # Functions dependencies
├── firebase.json          # Firebase project configuration
├── .firebaserc           # Firebase project settings
└── README.md             # This file
```

## 🛠️ Setup Instructions

### **1. Prerequisites**
- Node.js 18+ installed
- Firebase CLI installed (`npm install -g firebase-tools`)
- Firebase project created

### **2. Firebase Configuration**
1. Update `firebase-config.js` with your Firebase project credentials
2. Update `.firebaserc` with your project ID
3. Deploy Firebase Functions: `firebase deploy --only functions`

### **3. Database Setup**
1. Start local server: `python3 -m http.server 8000`
2. Open: `http://localhost:8000/populate-data.html`
3. Click all setup buttons in sequence to populate test data

### **4. Testing**
1. Use the comprehensive testing guide: `http://localhost:8000/production-testing.html`
2. Test with provided credentials for different user roles
3. Verify all features work as expected

## 👥 Test User Credentials

| Role | Email | Features |
|------|-------|----------|
| **Staff** | admin@srm.com | Full admin access, analytics, budget review |
| **Club Head** | bob@srm.com | Resource booking, budget requests |
| **Student** | alice@srm.com, charlie@srm.com | Basic resource access |

*Use any password - Firebase Auth will create accounts automatically*

## 🔧 Firebase Functions

### **Production Functions**
- `createUserDocument` - Auto-creates user profiles on registration
- `createBooking` - Handles resource bookings with conflict detection
- `requestBudget` - Processes budget requests from club heads
- `reviewBudgetRequest` - Staff approval/rejection workflow
- `joinWaitlist` - Heap-based waitlist management
- `processWaitlist` - Priority queue processing
- `dailyAnalytics` - Scheduled RFM analysis (runs daily at 2 AM UTC)
- `triggerAnalytics` - Manual analytics generation for staff
- `getBudgetRequestStats` - Dashboard statistics

## 📊 Advanced Algorithms

### **Waitlist Priority System**
- **Heap-based Implementation** - Min-heap for efficient priority management
- **Role-based Priority** - Staff > Club Head > Student
- **FIFO within Roles** - Fair queuing within same permission level

### **RFM Analysis**
- **Recency** - Days since last platform activity
- **Frequency** - Total interactions in 90-day period
- **Monetary** - Approved budget amounts (value proxy)
- **User Segmentation** - Champions, Loyal Customers, At Risk, etc.

## 🔒 Security Features

- **Authentication Required** - All operations require valid login
- **Role-based Permissions** - Feature access based on user roles
- **Server-side Validation** - Firebase Functions enforce business rules
- **Audit Logging** - Complete activity tracking for compliance
- **Input Validation** - Comprehensive client and server-side checks

## 📱 Usage

### **For Students**
1. Register/login with email
2. Browse available resources
3. Book resources for specific time slots
4. Join waitlists for fully-booked resources

### **For Club Heads**
1. All student features plus:
2. Submit budget requests for events
3. Track request status and approval history

### **For Staff**
1. All previous features plus:
2. Review and approve/reject budget requests
3. Access administrative dashboard
4. Generate analytics and reports

## 🚀 Deployment

### **Local Development**
```bash
# Start local server
python3 -m http.server 8000

# Access application
open http://localhost:8000
```

### **Production Deployment**
1. Deploy Functions: `firebase deploy --only functions`
2. Deploy Hosting: `firebase deploy --only hosting` (if configured)
3. Update security rules in Firebase Console
4. Set up monitoring and alerts

## 📈 Analytics Dashboard

- **Platform Metrics** - User engagement, resource utilization
- **RFM Segmentation** - User behavior analysis
- **Budget Analytics** - Approval rates, spending patterns
- **Real-time Statistics** - Live platform health monitoring

## 🧪 Testing

Use the comprehensive testing guide at `/production-testing.html` which covers:
- Authentication workflows
- Resource management
- Waitlist algorithms
- Budget request processes
- Staff administration
- Analytics generation
- Error handling
- Performance testing

## 🤝 Contributing

1. Follow the existing code structure
2. Test all changes thoroughly
3. Update documentation as needed
4. Ensure Firebase Functions pass all tests

## 📄 License

This project is created for educational purposes and campus resource management.

---

**🎯 Production Ready** - All features tested and verified working
**📊 Analytics Enabled** - RFM analysis and user segmentation
**🔒 Secure** - Role-based access control and audit logging
**⚡ Scalable** - Firebase backend with real-time capabilities

## Phase 1: Project Scaffolding ✅

### Setup Instructions

1. **Firebase Configuration**
   - Replace the placeholder values in `firebase-config.js` with your actual Firebase project configuration
   - Get your config from Firebase Console > Project Settings > Web Apps

2. **Testing the Setup**
   - Open `index.html` in your browser
   - Open Developer Tools (F12)
   - Check the Console tab for Firebase initialization messages
   - You should see no errors if everything is configured correctly

### Current Features
- Basic HTML structure with Tailwind CSS styling
- Firebase v9 modular SDK integration
- Authentication and Firestore database setup
- Responsive design with clean UI
- **User authentication system (signup/signin/signout)**
- **Automatic user role assignment via Firebase Functions**
- **Tab-based authentication interface**
- **Form validation and error handling**
- **Authentication state management**
- **Resource booking system with real-time conflict detection**
- **Modal-based booking forms with date/time selection**
- **Firebase Functions for secure booking creation**
- **Responsive resource cards with availability status**
- **Role-based access control for different user types**
- **Club head exclusive budget request module**
- **Server-side role validation and permission management**
- **Comprehensive budget request form with validation**
- **Staff administration dashboard with request review**
- **Real-time approve/reject functionality**
- **Audit logging for all administrative actions**
- **Statistics panel for budget request oversight**

### Next Steps
- Configure your actual Firebase project
- Implement authentication functionality
- Add database operations
- Build the main application features

## Project Structure
```
/
├── index.html              # Main HTML file with auth UI and booking interface
├── firebase-config.js      # Firebase configuration and initialization
├── auth.js                # Authentication functions and state management
├── app.js                 # Resource booking functionality and UI management
├── functions/             # Firebase Functions directory
│   ├── index.js           # Cloud functions for user management and booking system
│   └── package.json       # Functions dependencies
├── firebase.json          # Firebase project configuration
├── .firebaserc           # Firebase project settings
├── test-users.html       # User testing interface
├── PHASE3_SETUP.md       # Phase 3 setup instructions
├── TEST_USERS_GUIDE.md   # User testing guide
└── README.md             # This file
```

## Phase Milestones
- [x] Phase 1: Project Scaffolding - Basic structure and Firebase connection
- [x] Phase 2: Core Authentication & Role Management - User signup/signin with automatic role assignment
- [x] Phase 3: Resource Booking Module (Student View) - Students can view and book resources with conflict detection
- [x] Phase 4: Budget Request Module (Club Head View) - Role-based access control with budget request functionality
- [x] Phase 5: Staff Administration Dashboard - Complete admin interface for budget request review and approval

## Phase 2: Setup Instructions

### Firebase Functions Setup
1. **Install Firebase CLI** (if not already installed):
   ```bash
   npm install -g firebase-tools
   ```

2. **Login to Firebase**:
   ```bash
   firebase login
   ```

3. **Initialize Firebase in your project**:
   ```bash
   firebase init
   ```
   - Select "Functions" and "Hosting"
   - Choose your existing Firebase project
   - Select JavaScript for Functions
   - Install dependencies when prompted

4. **Deploy Firebase Functions**:
   ```bash
   cd functions
   npm install
   cd ..
   firebase deploy --only functions
   ```

## Testing Without Firebase (UI Structure Test)

1. **Open `test.html`** in your browser
   - This tests the UI structure without Firebase
   - Tab switching should work
   - Demo login/signup should show the dashboard
   - No console errors should appear

2. **Check browser console** - should see: "Test mode loaded - UI structure is working"

## Testing With Firebase (Full Functionality)

1. **Complete Firebase setup** (see FIREBASE_SETUP.md)
2. **Open `index.html`** in your browser  
3. **Check console** - should see Firebase initialization messages
4. **Test signup/signin** functionality
5. **Verify in Firestore** - user documents with role: "student"

✅ **Milestone**: New users automatically get a `role: "student"` field in Firestore