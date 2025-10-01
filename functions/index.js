const { onRequest } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { beforeUserCreated } = require("firebase-functions/v2/identity");
const { onCall } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");

// Import the Firebase Admin SDK
const admin = require("firebase-admin");

// Initialize Firebase Admin (if not already initialized)
if (!admin.apps.length) {
    admin.initializeApp();
}

const db = admin.firestore();

/**
 * Firebase Function that triggers when a new user is created
 * Automatically creates a user document in Firestore with default role
 */
exports.createUserDocument = beforeUserCreated(async (event) => {
    const user = event.data;
    
    try {
        // Create user document in Firestore
        await db.collection('users').doc(user.uid).set({
            uid: user.uid,
            email: user.email,
            role: 'student', // Default role for all new users
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            profile: {
                displayName: user.email.split('@')[0], // Use email prefix as default display name
                photoURL: null,
                bio: '',
                department: '',
                year: '',
                rollNumber: ''
            },
            settings: {
                notifications: true,
                theme: 'light',
                language: 'en'
            }
        });

        console.log(`User document created for UID: ${user.uid} with role: student`);
        
    } catch (error) {
        console.error('Error creating user document:', error);
        throw new Error('Failed to create user document');
    }
});

/**
 * Callable Firebase Function to create a booking
 * Checks for overlapping bookings and creates new booking if no conflicts
 */
exports.createBooking = onCall({
    cors: true,
    region: 'us-central1'
}, async (request) => {
    try {
        // Check if user is authenticated
        if (!request.auth) {
            throw new Error('User must be authenticated to create a booking');
        }

        const { resourceId, startTime, endTime, purpose } = request.data;
        const userId = request.auth.uid;

        // Validate input
        if (!resourceId || !startTime || !endTime) {
            throw new Error('Missing required fields: resourceId, startTime, endTime');
        }

        // Parse dates
        const startDate = new Date(startTime);
        const endDate = new Date(endTime);

        // Validate dates
        if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
            throw new Error('Invalid date format for startTime or endTime');
        }

        if (startDate >= endDate) {
            throw new Error('Start time must be before end time');
        }

        if (startDate < new Date()) {
            throw new Error('Cannot book resources in the past');
        }

        // Check if resource exists
        const resourceRef = db.collection('resources').doc(resourceId);
        const resourceDoc = await resourceRef.get();

        if (!resourceDoc.exists) {
            throw new Error('Resource not found');
        }

        const resourceData = resourceDoc.data();
        if (resourceData.status !== 'available') {
            throw new Error('Resource is not available for booking');
        }

        // Check for overlapping bookings
        const bookingsRef = db.collection('bookings');
        const overlappingBookings = await bookingsRef
            .where('resourceId', '==', resourceId)
            .where('status', '==', 'confirmed')
            .get();

        // Check each existing booking for overlap
        for (const bookingDoc of overlappingBookings.docs) {
            const booking = bookingDoc.data();
            const existingStart = booking.startTime.toDate();
            const existingEnd = booking.endTime.toDate();

            // Check for overlap: new booking starts before existing ends AND new booking ends after existing starts
            if (startDate < existingEnd && endDate > existingStart) {
                throw new Error(`Time slot conflicts with existing booking from ${existingStart.toLocaleString()} to ${existingEnd.toLocaleString()}`);
            }
        }

        // Get user information
        const userDoc = await db.collection('users').doc(userId).get();
        const userData = userDoc.exists ? userDoc.data() : { email: request.auth.token.email };

        // Create new booking
        const bookingData = {
            resourceId: resourceId,
            resourceName: resourceData.name,
            userId: userId,
            userEmail: userData.email,
            startTime: admin.firestore.Timestamp.fromDate(startDate),
            endTime: admin.firestore.Timestamp.fromDate(endDate),
            purpose: purpose || 'No purpose specified',
            status: 'confirmed',
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        const bookingRef = await db.collection('bookings').add(bookingData);

        console.log(`✅ Booking created: ${bookingRef.id} for resource ${resourceId} by user ${userId}`);

        return {
            success: true,
            bookingId: bookingRef.id,
            message: 'Booking created successfully',
            booking: {
                id: bookingRef.id,
                resourceName: resourceData.name,
                startTime: startTime,
                endTime: endTime,
                status: 'confirmed'
            }
        };

    } catch (error) {
        console.error('❌ Error creating booking:', error);
        throw new Error(error.message || 'Failed to create booking');
    }
});

/**
 * Callable Firebase Function to submit budget requests (Club Head only)
 */
exports.requestBudget = onCall({
    cors: true,
    region: 'us-central1'
}, async (request) => {
    try {
        // Check if user is authenticated
        if (!request.auth) {
            throw new Error('User must be authenticated to submit budget requests');
        }

        const userId = request.auth.uid;
        const { eventName, eventDescription, requestedAmount, eventDate, category, justification } = request.data;

        // Validate input
        if (!eventName || !eventDescription || !requestedAmount || !eventDate || !category) {
            throw new Error('Missing required fields: eventName, eventDescription, requestedAmount, eventDate, category');
        }

        // Validate amount
        if (typeof requestedAmount !== 'number' || requestedAmount <= 0) {
            throw new Error('Requested amount must be a positive number');
        }

        // Validate date
        const eventDateTime = new Date(eventDate);
        if (isNaN(eventDateTime.getTime())) {
            throw new Error('Invalid event date format');
        }

        if (eventDateTime < new Date()) {
            throw new Error('Event date cannot be in the past');
        }

        // Check user role - CRITICAL: Only club heads can submit budget requests
        const userDoc = await db.collection('users').doc(userId).get();
        
        if (!userDoc.exists) {
            throw new Error('User document not found. Please contact administrator.');
        }

        const userData = userDoc.data();
        
        if (userData.role !== 'club_head') {
            console.log(`❌ Permission denied: User ${userId} with role '${userData.role}' attempted to submit budget request`);
            throw new Error('Permission denied: Only club heads can submit budget requests');
        }

        console.log(`✅ Club head verification passed for user ${userId} (${userData.email})`);

        // Generate request ID
        const requestRef = db.collection('budget_requests').doc();
        const requestId = requestRef.id;

        // Create budget request document
        const budgetRequestData = {
            requestId: requestId,
            eventName: eventName,
            eventDescription: eventDescription,
            requestedAmount: requestedAmount,
            eventDate: admin.firestore.Timestamp.fromDate(eventDateTime),
            category: category,
            justification: justification || 'No additional justification provided',
            
            // Submitter information
            submittedBy: userId,
            submitterEmail: userData.email,
            submitterName: userData.profile?.displayName || userData.email.split('@')[0],
            clubName: userData.profile?.clubName || 'Not specified',
            
            // Request status and timestamps
            status: 'pending',
            submittedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            
            // Admin fields (to be filled later)
            reviewedBy: null,
            reviewedAt: null,
            reviewComments: '',
            approvedAmount: null,
            
            // Additional metadata
            priority: 'normal',
            department: userData.profile?.department || 'Not specified'
        };

        // Save to Firestore
        await requestRef.set(budgetRequestData);

        console.log(`✅ Budget request created: ${requestId} for event '${eventName}' by ${userData.email}`);

        // Return success response
        return {
            success: true,
            requestId: requestId,
            message: 'Budget request submitted successfully',
            request: {
                id: requestId,
                eventName: eventName,
                requestedAmount: requestedAmount,
                eventDate: eventDate,
                status: 'pending',
                submittedAt: new Date().toISOString()
            }
        };

    } catch (error) {
        console.error('❌ Error submitting budget request:', error);
        
        // Handle specific permission errors
        if (error.message.includes('Permission denied') || error.message.includes('club_head')) {
            throw new Error('Permission denied: Only club heads can submit budget requests');
        }
        
        throw new Error(error.message || 'Failed to submit budget request');
    }
});

/**
 * Callable Firebase Function to review budget requests (Staff only)
 */
exports.reviewBudgetRequest = onCall({
    cors: true,
    region: 'us-central1'
}, async (request) => {
    try {
        // Check if user is authenticated
        if (!request.auth) {
            throw new Error('User must be authenticated to review budget requests');
        }

        const userId = request.auth.uid;
        const { requestId, decision, reviewComments } = request.data;

        // Validate input
        if (!requestId || !decision) {
            throw new Error('Missing required fields: requestId, decision');
        }

        if (!['approved', 'rejected'].includes(decision)) {
            throw new Error('Decision must be either "approved" or "rejected"');
        }

        // Check user role - CRITICAL: Only staff can review budget requests
        const userDoc = await db.collection('users').doc(userId).get();
        
        if (!userDoc.exists) {
            throw new Error('User document not found. Please contact administrator.');
        }

        const userData = userDoc.data();
        
        if (userData.role !== 'staff') {
            console.log(`❌ Permission denied: User ${userId} with role '${userData.role}' attempted to review budget request`);
            throw new Error('Permission denied: Only staff members can review budget requests');
        }

        console.log(`✅ Staff verification passed for user ${userId} (${userData.email})`);

        // Check if budget request exists
        const budgetRequestRef = db.collection('budget_requests').doc(requestId);
        const budgetRequestDoc = await budgetRequestRef.get();

        if (!budgetRequestDoc.exists) {
            throw new Error('Budget request not found');
        }

        const budgetRequestData = budgetRequestDoc.data();

        // Check if request is still pending
        if (budgetRequestData.status !== 'pending') {
            throw new Error(`Request has already been ${budgetRequestData.status}. Cannot modify.`);
        }

        // Update the budget request
        const updateData = {
            status: decision,
            reviewedBy: userId,
            reviewerEmail: userData.email,
            reviewerName: userData.profile?.displayName || userData.email.split('@')[0],
            reviewedAt: admin.firestore.FieldValue.serverTimestamp(),
            reviewComments: reviewComments || '',
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        // If approved, could add logic for budget allocation tracking
        if (decision === 'approved') {
            updateData.approvedAmount = budgetRequestData.requestedAmount;
            updateData.approvedAt = admin.firestore.FieldValue.serverTimestamp();
        }

        await budgetRequestRef.update(updateData);

        console.log(`✅ Budget request ${decision}: ${requestId} by staff ${userData.email}`);

        // Log the review action for audit purposes
        await db.collection('audit_logs').add({
            action: 'budget_request_review',
            requestId: requestId,
            reviewerId: userId,
            reviewerEmail: userData.email,
            decision: decision,
            originalAmount: budgetRequestData.requestedAmount,
            eventName: budgetRequestData.eventName,
            submitterEmail: budgetRequestData.submitterEmail,
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });

        // Return success response
        return {
            success: true,
            requestId: requestId,
            decision: decision,
            message: `Budget request ${decision} successfully`,
            reviewedBy: userData.email,
            reviewedAt: new Date().toISOString(),
            request: {
                id: requestId,
                eventName: budgetRequestData.eventName,
                status: decision,
                reviewedBy: userData.email
            }
        };

    } catch (error) {
        console.error('❌ Error reviewing budget request:', error);
        
        // Handle specific permission errors
        if (error.message.includes('Permission denied') || error.message.includes('staff')) {
            throw new Error('Permission denied: Only staff members can review budget requests');
        }
        
        throw new Error(error.message || 'Failed to review budget request');
    }
});

/**
 * Function to get budget request statistics (for staff dashboard)
 */
exports.getBudgetRequestStats = onCall({
    cors: true,
    region: 'us-central1'
}, async (request) => {
    try {
        // Check if user is authenticated and is staff
        if (!request.auth) {
            throw new Error('User must be authenticated');
        }

        const userDoc = await db.collection('users').doc(request.auth.uid).get();
        
        if (!userDoc.exists || userDoc.data().role !== 'staff') {
            throw new Error('Permission denied: Staff access required');
        }

        // Get statistics
        const budgetRequestsRef = db.collection('budget_requests');
        
        const [pendingSnapshot, approvedSnapshot, rejectedSnapshot] = await Promise.all([
            budgetRequestsRef.where('status', '==', 'pending').get(),
            budgetRequestsRef.where('status', '==', 'approved').get(),
            budgetRequestsRef.where('status', '==', 'rejected').get()
        ]);

        // Calculate total amounts
        let totalApprovedAmount = 0;
        let totalRequestedAmount = 0;

        approvedSnapshot.docs.forEach(doc => {
            const data = doc.data();
            totalApprovedAmount += data.approvedAmount || 0;
        });

        // Calculate total requested amount from all requests
        const allSnapshot = await budgetRequestsRef.get();
        allSnapshot.docs.forEach(doc => {
            const data = doc.data();
            totalRequestedAmount += data.requestedAmount || 0;
        });

        return {
            pending: pendingSnapshot.size,
            approved: approvedSnapshot.size,
            rejected: rejectedSnapshot.size,
            totalRequests: allSnapshot.size,
            totalApprovedAmount: totalApprovedAmount,
            totalRequestedAmount: totalRequestedAmount
        };

    } catch (error) {
        console.error('❌ Error getting budget request stats:', error);
        throw new Error(error.message || 'Failed to get statistics');
    }
});

/**
 * Min-Heap implementation for waitlist management
 * Priority is determined by timestamp (FIFO) and user role
 */
class WaitlistHeap {
    constructor() {
        this.heap = [];
    }

    // Calculate priority: lower number = higher priority
    // Staff get priority 0, club_heads get priority 1, students get priority 2
    // Within same role, earlier timestamp gets higher priority
    calculatePriority(userRole, timestamp) {
        const roleWeight = {
            'staff': 0,
            'club_head': 1,
            'student': 2
        };
        
        const rolePriority = roleWeight[userRole] || 2;
        // Use negative timestamp so earlier times have lower numbers (higher priority)
        return rolePriority * 1000000 + (-timestamp);
    }

    // Get parent index
    getParentIndex(index) {
        return Math.floor((index - 1) / 2);
    }

    // Get left child index
    getLeftChildIndex(index) {
        return 2 * index + 1;
    }

    // Get right child index
    getRightChildIndex(index) {
        return 2 * index + 2;
    }

    // Swap elements
    swap(index1, index2) {
        [this.heap[index1], this.heap[index2]] = [this.heap[index2], this.heap[index1]];
    }

    // Add element to heap
    insert(element) {
        this.heap.push(element);
        this.heapifyUp(this.heap.length - 1);
    }

    // Remove and return minimum element
    extractMin() {
        if (this.heap.length === 0) return null;
        
        const min = this.heap[0];
        const last = this.heap.pop();
        
        if (this.heap.length > 0) {
            this.heap[0] = last;
            this.heapifyDown(0);
        }
        
        return min;
    }

    // Bubble up to maintain heap property
    heapifyUp(index) {
        const parentIndex = this.getParentIndex(index);
        
        if (parentIndex >= 0 && this.heap[parentIndex].priority > this.heap[index].priority) {
            this.swap(parentIndex, index);
            this.heapifyUp(parentIndex);
        }
    }

    // Bubble down to maintain heap property
    heapifyDown(index) {
        const leftChildIndex = this.getLeftChildIndex(index);
        const rightChildIndex = this.getRightChildIndex(index);
        let smallestIndex = index;

        if (leftChildIndex < this.heap.length && 
            this.heap[leftChildIndex].priority < this.heap[smallestIndex].priority) {
            smallestIndex = leftChildIndex;
        }

        if (rightChildIndex < this.heap.length && 
            this.heap[rightChildIndex].priority < this.heap[smallestIndex].priority) {
            smallestIndex = rightChildIndex;
        }

        if (smallestIndex !== index) {
            this.swap(index, smallestIndex);
            this.heapifyDown(smallestIndex);
        }
    }

    // Get size of heap
    size() {
        return this.heap.length;
    }

    // Check if heap is empty
    isEmpty() {
        return this.heap.length === 0;
    }

    // Peek at minimum element without removing
    peek() {
        return this.heap.length > 0 ? this.heap[0] : null;
    }

    // Get all elements as sorted array (for debugging)
    toSortedArray() {
        const result = [];
        const tempHeap = [...this.heap];
        
        while (!this.isEmpty()) {
            result.push(this.extractMin());
        }
        
        this.heap = tempHeap;
        return result;
    }
}

/**
 * Join waitlist for a fully booked resource
 */
exports.joinWaitlist = onCall({
    cors: true,
    region: 'us-central1'
}, async (request) => {
    const { uid } = request.auth || {};
    const { resourceId, resourceName } = request.data;

    if (!uid) {
        throw new Error('User must be authenticated');
    }

    if (!resourceId || !resourceName) {
        throw new Error('Resource ID and name are required');
    }

    try {
        // Get user data for role-based priority
        const userDoc = await db.collection('users').doc(uid).get();
        if (!userDoc.exists()) {
            throw new Error('User not found');
        }

        const userData = userDoc.data();
        const userRole = userData.role || 'student';

        // Check if resource exists
        const resourceDoc = await db.collection('resources').doc(resourceId).get();
        if (!resourceDoc.exists()) {
            throw new Error('Resource not found');
        }

        const resourceData = resourceDoc.data();

        // Check if resource is actually fully booked
        if (resourceData.status !== 'booked') {
            throw new Error('Resource is not fully booked');
        }

        // Check if user is already on waitlist
        const existingWaitlistQuery = await db
            .collection('waitlists')
            .where('resourceId', '==', resourceId)
            .where('userId', '==', uid)
            .where('status', '==', 'active')
            .get();

        if (!existingWaitlistQuery.empty) {
            throw new Error('You are already on the waitlist for this resource');
        }

        // Get current waitlist for this resource
        const waitlistQuery = await db
            .collection('waitlists')
            .where('resourceId', '==', resourceId)
            .where('status', '==', 'active')
            .get();

        // Build heap from existing waitlist
        const heap = new WaitlistHeap();
        const waitlistEntries = [];

        waitlistQuery.forEach(doc => {
            const entry = { id: doc.id, ...doc.data() };
            waitlistEntries.push(entry);
            
            const priority = heap.calculatePriority(entry.userRole, entry.joinedAt.toMillis());
            heap.insert({
                ...entry,
                priority: priority
            });
        });

        // Add new user to heap
        const timestamp = Date.now();
        const priority = heap.calculatePriority(userRole, timestamp);
        
        const newEntry = {
            userId: uid,
            userName: userData.profile?.displayName || userData.email,
            userRole: userRole,
            resourceId: resourceId,
            resourceName: resourceName,
            joinedAt: admin.firestore.Timestamp.fromMillis(timestamp),
            status: 'active',
            priority: priority
        };

        heap.insert(newEntry);

        // Calculate position in waitlist
        let position = 1;
        const sortedWaitlist = heap.toSortedArray();
        
        for (let i = 0; i < sortedWaitlist.length; i++) {
            if (sortedWaitlist[i].userId === uid) {
                position = i + 1;
                break;
            }
        }

        // Save to Firestore
        const batch = db.batch();
        
        const waitlistRef = db.collection('waitlists').doc();
        batch.set(waitlistRef, {
            userId: uid,
            userName: userData.profile?.displayName || userData.email,
            userRole: userRole,
            resourceId: resourceId,
            resourceName: resourceName,
            joinedAt: admin.firestore.FieldValue.serverTimestamp(),
            status: 'active',
            position: position,
            notified: false
        });

        // Create audit log
        const auditRef = db.collection('auditLogs').doc();
        batch.set(auditRef, {
            action: 'waitlist_join',
            performedBy: uid,
            targetId: resourceId,
            targetType: 'resource',
            details: {
                resourceName: resourceName,
                position: position,
                userRole: userRole
            },
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });

        await batch.commit();

        return {
            success: true,
            message: `Successfully joined waitlist for ${resourceName}`,
            position: position,
            waitlistId: waitlistRef.id
        };

    } catch (error) {
        console.error('Error joining waitlist:', error);
        throw new Error(`Failed to join waitlist: ${error.message}`);
    }
});

/**
 * Process waitlist when a booking is cancelled or expires
 * This function promotes the next person in the priority queue
 */
exports.processWaitlist = onCall({
    cors: true,
    region: 'us-central1'
}, async (request) => {
    const { uid } = request.auth || {};
    const { resourceId } = request.data;

    if (!uid) {
        throw new Error('User must be authenticated');
    }

    if (!resourceId) {
        throw new Error('Resource ID is required');
    }

    try {
        // Get active waitlist for this resource
        const waitlistQuery = await db
            .collection('waitlists')
            .where('resourceId', '==', resourceId)
            .where('status', '==', 'active')
            .get();

        if (waitlistQuery.empty) {
            return { success: true, message: 'No one on waitlist', promoted: null };
        }

        // Build heap from waitlist entries
        const heap = new WaitlistHeap();
        const waitlistEntries = [];

        waitlistQuery.forEach(doc => {
            const entry = { id: doc.id, ...doc.data() };
            waitlistEntries.push(entry);
            
            const priority = heap.calculatePriority(entry.userRole, entry.joinedAt.toMillis());
            heap.insert({
                ...entry,
                priority: priority
            });
        });

        // Get the highest priority person
        const nextPerson = heap.extractMin();
        
        if (!nextPerson) {
            return { success: true, message: 'No one on waitlist', promoted: null };
        }

        // Update their waitlist status
        const batch = db.batch();
        
        const waitlistRef = db.collection('waitlists').doc(nextPerson.id);
        batch.update(waitlistRef, {
            status: 'promoted',
            promotedAt: admin.firestore.FieldValue.serverTimestamp(),
            notified: true
        });

        // Create audit log
        const auditRef = db.collection('auditLogs').doc();
        batch.set(auditRef, {
            action: 'waitlist_promotion',
            performedBy: uid,
            targetId: resourceId,
            targetType: 'resource',
            details: {
                promotedUserId: nextPerson.userId,
                promotedUserName: nextPerson.userName,
                promotedUserRole: nextPerson.userRole,
                resourceName: nextPerson.resourceName
            },
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });

        await batch.commit();

        // TODO: Send notification to promoted user (email, push notification, etc.)
        console.log(`🎉 User ${nextPerson.userName} promoted from waitlist for ${nextPerson.resourceName}`);

        return {
            success: true,
            message: 'Successfully promoted next person from waitlist',
            promoted: {
                userId: nextPerson.userId,
                userName: nextPerson.userName,
                userRole: nextPerson.userRole,
                resourceName: nextPerson.resourceName
            }
        };

    } catch (error) {
        console.error('Error processing waitlist:', error);
        throw new Error(`Failed to process waitlist: ${error.message}`);
    }
});

/**
 * Scheduled function that runs daily to calculate analytics
 * Implements RFM Analysis and NPS calculations
 */
exports.dailyAnalytics = onSchedule({
    schedule: "0 2 * * *", // Run daily at 2 AM UTC
    timeZone: "UTC",
    region: "us-central1"
}, async (event) => {
    console.log("🔄 Starting daily analytics calculation...");
    
    try {
        const today = new Date();
        const thirtyDaysAgo = new Date(today.getTime() - (30 * 24 * 60 * 60 * 1000));
        const ninetyDaysAgo = new Date(today.getTime() - (90 * 24 * 60 * 60 * 1000));
        
        // Get all users
        const usersSnapshot = await db.collection('users').get();
        const userAnalytics = [];
        
        for (const userDoc of usersSnapshot.docs) {
            const userId = userDoc.id;
            const userData = userDoc.data();
            
            // Calculate RFM metrics
            const rfmMetrics = await calculateRFMMetrics(userId, thirtyDaysAgo, ninetyDaysAgo);
            
            // Calculate engagement score
            const engagementScore = await calculateEngagementScore(userId, thirtyDaysAgo);
            
            userAnalytics.push({
                userId: userId,
                userName: userData.profile?.displayName || userData.email,
                userRole: userData.role,
                ...rfmMetrics,
                engagementScore: engagementScore,
                calculatedAt: admin.firestore.FieldValue.serverTimestamp()
            });
        }
        
        // Calculate platform-wide metrics
        const platformMetrics = await calculatePlatformMetrics(thirtyDaysAgo);
        
        // Save analytics to Firestore
        const batch = db.batch();
        
        // Save individual user analytics
        userAnalytics.forEach(analytics => {
            const analyticsRef = db.collection('analytics').doc(`${analytics.userId}_${today.toISOString().split('T')[0]}`);
            batch.set(analyticsRef, analytics);
        });
        
        // Save platform-wide metrics
        const platformRef = db.collection('platformMetrics').doc(today.toISOString().split('T')[0]);
        batch.set(platformRef, {
            ...platformMetrics,
            calculatedAt: admin.firestore.FieldValue.serverTimestamp(),
            date: today.toISOString().split('T')[0]
        });
        
        await batch.commit();
        
        console.log(`✅ Daily analytics completed for ${userAnalytics.length} users`);
        console.log(`📊 Platform metrics:`, platformMetrics);
        
    } catch (error) {
        console.error('❌ Error in daily analytics:', error);
        throw error;
    }
});

/**
 * Calculate RFM (Recency, Frequency, Monetary) metrics for a user
 */
async function calculateRFMMetrics(userId, thirtyDaysAgo, ninetyDaysAgo) {
    try {
        // Get user's bookings in the last 90 days
        const bookingsQuery = await db
            .collection('bookings')
            .where('userId', '==', userId)
            .where('createdAt', '>=', admin.firestore.Timestamp.fromDate(ninetyDaysAgo))
            .get();
        
        // Get user's budget requests in the last 90 days
        const budgetRequestsQuery = await db
            .collection('budgetRequests')
            .where('requestedBy', '==', userId)
            .where('createdAt', '>=', admin.firestore.Timestamp.fromDate(ninetyDaysAgo))
            .get();
        
        // Calculate Recency (days since last activity)
        let lastActivityDate = null;
        
        bookingsQuery.forEach(doc => {
            const bookingDate = doc.data().createdAt.toDate();
            if (!lastActivityDate || bookingDate > lastActivityDate) {
                lastActivityDate = bookingDate;
            }
        });
        
        budgetRequestsQuery.forEach(doc => {
            const requestDate = doc.data().createdAt.toDate();
            if (!lastActivityDate || requestDate > lastActivityDate) {
                lastActivityDate = requestDate;
            }
        });
        
        const recency = lastActivityDate ? 
            Math.floor((new Date() - lastActivityDate) / (1000 * 60 * 60 * 24)) : 999;
        
        // Calculate Frequency (total activities in 90 days)
        const frequency = bookingsQuery.size + budgetRequestsQuery.size;
        
        // Calculate Monetary (approved budget amounts - proxy for value)
        let monetary = 0;
        budgetRequestsQuery.forEach(doc => {
            const data = doc.data();
            if (data.status === 'approved' && data.approvedAmount) {
                monetary += data.approvedAmount;
            }
        });
        
        // Calculate RFM scores (1-5 scale)
        const recencyScore = calculateRFMScore(recency, [0, 7, 14, 30, 60], true); // Lower is better
        const frequencyScore = calculateRFMScore(frequency, [0, 1, 3, 6, 10], false); // Higher is better
        const monetaryScore = calculateRFMScore(monetary, [0, 100, 500, 1000, 5000], false); // Higher is better
        
        // Calculate overall RFM segment
        const rfmSegment = calculateRFMSegment(recencyScore, frequencyScore, monetaryScore);
        
        return {
            recency: recency,
            frequency: frequency,
            monetary: monetary,
            recencyScore: recencyScore,
            frequencyScore: frequencyScore,
            monetaryScore: monetaryScore,
            rfmSegment: rfmSegment
        };
        
    } catch (error) {
        console.error(`Error calculating RFM for user ${userId}:`, error);
        return {
            recency: 999,
            frequency: 0,
            monetary: 0,
            recencyScore: 1,
            frequencyScore: 1,
            monetaryScore: 1,
            rfmSegment: 'New/Inactive'
        };
    }
}

/**
 * Calculate RFM score based on value and thresholds
 */
function calculateRFMScore(value, thresholds, lowerIsBetter = false) {
    let score = 1;
    
    for (let i = 0; i < thresholds.length; i++) {
        if (lowerIsBetter) {
            if (value <= thresholds[i]) {
                score = 5 - i;
                break;
            }
        } else {
            if (value >= thresholds[i]) {
                score = i + 1;
            }
        }
    }
    
    return Math.max(1, Math.min(5, score));
}

/**
 * Calculate RFM segment based on scores
 */
function calculateRFMSegment(recency, frequency, monetary) {
    const avgScore = (recency + frequency + monetary) / 3;
    
    if (recency >= 4 && frequency >= 4 && monetary >= 4) {
        return 'Champions';
    } else if (recency >= 3 && frequency >= 3 && monetary >= 3) {
        return 'Loyal Customers';
    } else if (recency >= 4 && frequency <= 2) {
        return 'Potential Loyalists';
    } else if (recency >= 4 && frequency >= 3 && monetary <= 2) {
        return 'New Customers';
    } else if (recency >= 3 && frequency <= 2 && monetary <= 2) {
        return 'Promising';
    } else if (recency <= 2 && frequency >= 3 && monetary >= 3) {
        return 'Need Attention';
    } else if (recency <= 2 && frequency <= 2 && monetary >= 3) {
        return 'About to Sleep';
    } else if (recency <= 2 && frequency >= 3 && monetary <= 2) {
        return 'At Risk';
    } else if (recency <= 2 && frequency <= 2 && monetary <= 2) {
        return 'Cannot Lose Them';
    } else {
        return 'Others';
    }
}

/**
 * Calculate engagement score for a user
 */
async function calculateEngagementScore(userId, thirtyDaysAgo) {
    try {
        // Get recent activities
        const [bookings, budgetRequests, waitlistEntries] = await Promise.all([
            db.collection('bookings')
                .where('userId', '==', userId)
                .where('createdAt', '>=', admin.firestore.Timestamp.fromDate(thirtyDaysAgo))
                .get(),
            db.collection('budgetRequests')
                .where('requestedBy', '==', userId)
                .where('createdAt', '>=', admin.firestore.Timestamp.fromDate(thirtyDaysAgo))
                .get(),
            db.collection('waitlists')
                .where('userId', '==', userId)
                .where('joinedAt', '>=', admin.firestore.Timestamp.fromDate(thirtyDaysAgo))
                .get()
        ]);
        
        // Calculate engagement score (0-100)
        let score = 0;
        
        // Bookings contribute most (40 points max)
        score += Math.min(40, bookings.size * 10);
        
        // Budget requests (30 points max)
        score += Math.min(30, budgetRequests.size * 15);
        
        // Waitlist participation (20 points max)
        score += Math.min(20, waitlistEntries.size * 10);
        
        // Bonus for consistency (10 points max)
        const totalActivities = bookings.size + budgetRequests.size + waitlistEntries.size;
        if (totalActivities >= 5) score += 10;
        else if (totalActivities >= 3) score += 5;
        
        return Math.min(100, score);
        
    } catch (error) {
        console.error(`Error calculating engagement score for user ${userId}:`, error);
        return 0;
    }
}

/**
 * Calculate platform-wide metrics and NPS
 */
async function calculatePlatformMetrics(thirtyDaysAgo) {
    try {
        const [users, bookings, budgetRequests, waitlists] = await Promise.all([
            db.collection('users').get(),
            db.collection('bookings')
                .where('createdAt', '>=', admin.firestore.Timestamp.fromDate(thirtyDaysAgo))
                .get(),
            db.collection('budgetRequests')
                .where('createdAt', '>=', admin.firestore.Timestamp.fromDate(thirtyDaysAgo))
                .get(),
            db.collection('waitlists')
                .where('joinedAt', '>=', admin.firestore.Timestamp.fromDate(thirtyDaysAgo))
                .get()
        ]);
        
        // Calculate basic metrics
        const totalUsers = users.size;
        const activeUsers = new Set();
        
        bookings.forEach(doc => activeUsers.add(doc.data().userId));
        budgetRequests.forEach(doc => activeUsers.add(doc.data().requestedBy));
        waitlists.forEach(doc => activeUsers.add(doc.data().userId));
        
        const userEngagementRate = totalUsers > 0 ? (activeUsers.size / totalUsers) * 100 : 0;
        
        // Calculate resource utilization
        const resourcesSnapshot = await db.collection('resources').get();
        const totalResources = resourcesSnapshot.size;
        const bookedResources = resourcesSnapshot.docs.filter(doc => 
            doc.data().status === 'booked'
        ).length;
        
        const resourceUtilization = totalResources > 0 ? (bookedResources / totalResources) * 100 : 0;
        
        // Calculate budget metrics
        let totalBudgetRequested = 0;
        let totalBudgetApproved = 0;
        let approvedRequests = 0;
        
        budgetRequests.forEach(doc => {
            const data = doc.data();
            totalBudgetRequested += data.requestedAmount || 0;
            if (data.status === 'approved') {
                totalBudgetApproved += data.approvedAmount || 0;
                approvedRequests++;
            }
        });
        
        const budgetApprovalRate = budgetRequests.size > 0 ? 
            (approvedRequests / budgetRequests.size) * 100 : 0;
        
        // Simulate NPS calculation (in real app, this would come from user surveys)
        const simulatedNPS = calculateSimulatedNPS(userEngagementRate, resourceUtilization, budgetApprovalRate);
        
        return {
            totalUsers: totalUsers,
            activeUsers: activeUsers.size,
            userEngagementRate: Math.round(userEngagementRate * 100) / 100,
            totalBookings: bookings.size,
            totalBudgetRequests: budgetRequests.size,
            totalWaitlistEntries: waitlists.size,
            resourceUtilization: Math.round(resourceUtilization * 100) / 100,
            totalBudgetRequested: totalBudgetRequested,
            totalBudgetApproved: totalBudgetApproved,
            budgetApprovalRate: Math.round(budgetApprovalRate * 100) / 100,
            simulatedNPS: simulatedNPS
        };
        
    } catch (error) {
        console.error('Error calculating platform metrics:', error);
        throw error;
    }
}

/**
 * Calculate simulated NPS based on platform metrics
 * In a real application, this would be based on actual user surveys
 */
function calculateSimulatedNPS(engagementRate, utilization, approvalRate) {
    // Weighted formula to simulate NPS based on platform health
    // Real NPS ranges from -100 to +100
    
    const engagementWeight = 0.4;
    const utilizationWeight = 0.3;
    const approvalWeight = 0.3;
    
    const normalizedEngagement = Math.min(100, engagementRate);
    const normalizedUtilization = Math.min(100, utilization);
    const normalizedApproval = Math.min(100, approvalRate);
    
    const weightedScore = (
        normalizedEngagement * engagementWeight +
        normalizedUtilization * utilizationWeight +
        normalizedApproval * approvalWeight
    );
    
    // Convert to NPS scale (-100 to +100)
    // Scores above 70 are excellent, 50-70 good, 0-50 poor, below 0 very poor
    const nps = (weightedScore - 50) * 2;
    
    return Math.round(Math.max(-100, Math.min(100, nps)));
}

/**
 * Manual trigger for analytics calculation (for testing)
 */
exports.triggerAnalytics = onCall({
    cors: true,
    region: 'us-central1'
}, async (request) => {
    const { uid } = request.auth || {};
    
    if (!uid) {
        throw new Error('User must be authenticated');
    }
    
    // Check if user is staff
    const userDoc = await db.collection('users').doc(uid).get();
    if (!userDoc.exists() || userDoc.data().role !== 'staff') {
        throw new Error('Permission denied: Staff access required');
    }
    
    try {
        console.log('🔄 Manually triggering analytics calculation...');
        
        // Call the same logic as scheduled function
        const today = new Date();
        const thirtyDaysAgo = new Date(today.getTime() - (30 * 24 * 60 * 60 * 1000));
        const ninetyDaysAgo = new Date(today.getTime() - (90 * 24 * 60 * 60 * 1000));
        
        // Get all users
        const usersSnapshot = await db.collection('users').get();
        const userAnalytics = [];
        
        for (const userDoc of usersSnapshot.docs) {
            const userId = userDoc.id;
            const userData = userDoc.data();
            
            const rfmMetrics = await calculateRFMMetrics(userId, thirtyDaysAgo, ninetyDaysAgo);
            const engagementScore = await calculateEngagementScore(userId, thirtyDaysAgo);
            
            userAnalytics.push({
                userId: userId,
                userName: userData.profile?.displayName || userData.email,
                userRole: userData.role,
                ...rfmMetrics,
                engagementScore: engagementScore
            });
        }
        
        const platformMetrics = await calculatePlatformMetrics(thirtyDaysAgo);
        
        return {
            success: true,
            message: 'Analytics calculated successfully',
            userCount: userAnalytics.length,
            platformMetrics: platformMetrics,
            topUsers: userAnalytics
                .sort((a, b) => b.engagementScore - a.engagementScore)
                .slice(0, 5)
        };
        
    } catch (error) {
        console.error('Error in manual analytics trigger:', error);
        throw new Error(`Failed to calculate analytics: ${error.message}`);
    }
});