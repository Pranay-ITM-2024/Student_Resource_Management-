// Import Firebase Firestore functions
import { 
    collection, 
    getDocs, 
    doc, 
    getDoc,
    query,
    orderBy,
    where 
} from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-firestore.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.3.0/firebase-functions.js';
import { db, auth } from './firebase-config.js';

// Initialize Firebase Functions
const functions = getFunctions();

// Current user data
let currentUser = null;
let currentUserData = null;

/**
 * Display resources fetched from Firestore
 */
export async function displayResources() {
    const resourcesContainer = document.getElementById('resources-container');
    
    if (!resourcesContainer) {
        console.error('Resources container not found');
        return;
    }

    try {
        // Show loading state
        resourcesContainer.innerHTML = `
            <div class="col-span-full flex justify-center items-center py-8">
                <div class="text-gray-500">Loading resources...</div>
            </div>
        `;

        // Fetch resources from Firestore
        const resourcesRef = collection(db, 'resources');
        const resourcesQuery = query(resourcesRef, orderBy('name'));
        const snapshot = await getDocs(resourcesQuery);

        if (snapshot.empty) {
            resourcesContainer.innerHTML = `
                <div class="col-span-full text-center py-8">
                    <div class="text-gray-500 mb-4">No resources available</div>
                    <p class="text-sm text-gray-400">Resources will appear here once they are added to the system.</p>
                </div>
            `;
            return;
        }

        // Clear loading state
        resourcesContainer.innerHTML = '';

        // Display each resource as a card
        snapshot.docs.forEach(docSnap => {
            const resource = docSnap.data();
            const resourceId = docSnap.id;
            
            const resourceCard = createResourceCard(resourceId, resource);
            resourcesContainer.appendChild(resourceCard);
        });

        console.log(`✅ Displayed ${snapshot.docs.length} resources`);

    } catch (error) {
        console.error('Error fetching resources:', error);
        resourcesContainer.innerHTML = `
            <div class="col-span-full text-center py-8">
                <div class="text-red-500 mb-2">Error loading resources</div>
                <p class="text-sm text-gray-500">${error.message}</p>
                <button onclick="displayResources()" class="mt-3 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">
                    Try Again
                </button>
            </div>
        `;
    }
}

/**
 * Create a resource card element
 */
function createResourceCard(resourceId, resource) {
    const card = document.createElement('div');
    card.className = 'bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow';
    
    // Determine availability status
    const isAvailable = resource.status === 'available';
    const isFullyBooked = resource.status === 'fully_booked';
    const statusColor = isAvailable ? 'text-green-600' : isFullyBooked ? 'text-orange-600' : 'text-red-600';
    const statusText = isAvailable ? 'Available' : isFullyBooked ? 'Fully Booked' : 'Unavailable';
    
    card.innerHTML = `
        <div class="flex justify-between items-start mb-4">
            <h3 class="text-lg font-semibold text-gray-900">${resource.name || 'Unnamed Resource'}</h3>
            <span class="px-2 py-1 text-xs font-medium rounded-full ${isAvailable ? 'bg-green-100 text-green-800' : isFullyBooked ? 'bg-orange-100 text-orange-800' : 'bg-red-100 text-red-800'}">
                ${statusText}
            </span>
        </div>
        
        <div class="space-y-2 mb-4">
            <p class="text-gray-600">${resource.description || 'No description available'}</p>
            <div class="flex items-center text-sm text-gray-500">
                <span class="mr-4">📍 ${resource.location || 'Location not specified'}</span>
                <span>👥 Capacity: ${resource.capacity || 'N/A'}</span>
            </div>
            ${resource.type ? `<p class="text-sm text-blue-600">Type: ${resource.type}</p>` : ''}
            ${isFullyBooked ? `<p class="text-sm text-orange-600">📋 Waitlist available</p>` : ''}
        </div>
        
        <div class="flex space-x-2">
            ${isAvailable ? `
                <button 
                    onclick="showBookingForm('${resourceId}', '${resource.name}')" 
                    class="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                    Book Resource
                </button>
            ` : isFullyBooked ? `
                <button 
                    onclick="joinResourceWaitlist('${resourceId}', '${resource.name}')" 
                    class="flex-1 bg-orange-600 text-white py-2 px-4 rounded-md hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                    Join Waitlist
                </button>
            ` : `
                <button 
                    class="flex-1 bg-gray-400 text-white py-2 px-4 rounded-md cursor-not-allowed"
                    disabled
                >
                    Unavailable
                </button>
            `}
            <button 
                onclick="viewResourceDetails('${resourceId}')" 
                class="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
                Details
            </button>
        </div>
    `;
    
    return card;
}

/**
 * Show booking form for a specific resource
 */
export function showBookingForm(resourceId, resourceName) {
    const modal = document.getElementById('booking-modal');
    const resourceNameEl = document.getElementById('booking-resource-name');
    const resourceIdInput = document.getElementById('booking-resource-id');
    
    if (!modal || !resourceNameEl || !resourceIdInput) {
        console.error('Booking modal elements not found');
        return;
    }

    // Set resource information
    resourceNameEl.textContent = resourceName;
    resourceIdInput.value = resourceId;
    
    // Reset form
    document.getElementById('booking-form').reset();
    document.getElementById('booking-error').classList.add('hidden');
    document.getElementById('booking-success').classList.add('hidden');
    
    // Set default date to today
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('booking-date').value = today;
    
    // Show modal
    modal.classList.remove('hidden');
}

/**
 * Hide booking form
 */
export function hideBookingForm() {
    const modal = document.getElementById('booking-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

/**
 * Submit booking request
 */
export async function submitBooking(event) {
    event.preventDefault();
    
    const submitBtn = document.getElementById('submit-booking-btn');
    const errorDiv = document.getElementById('booking-error');
    const successDiv = document.getElementById('booking-success');
    
    // Get form data
    const formData = new FormData(event.target);
    const resourceId = formData.get('resourceId');
    const date = formData.get('date');
    const startTime = formData.get('startTime');
    const endTime = formData.get('endTime');
    const purpose = formData.get('purpose');
    
    // Reset messages
    errorDiv.classList.add('hidden');
    successDiv.classList.add('hidden');
    
    // Validate form
    if (!resourceId || !date || !startTime || !endTime) {
        errorDiv.textContent = 'Please fill in all required fields';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    // Validate time logic
    if (startTime >= endTime) {
        errorDiv.textContent = 'End time must be after start time';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    // Check if user is authenticated
    if (!auth.currentUser) {
        errorDiv.textContent = 'You must be logged in to make a booking';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    try {
        // Disable submit button
        submitBtn.textContent = 'Creating Booking...';
        submitBtn.disabled = true;
        
        // Create datetime strings
        const startDateTime = `${date}T${startTime}:00`;
        const endDateTime = `${date}T${endTime}:00`;
        
        // Call Firebase Function
        const createBooking = httpsCallable(functions, 'createBooking');
        const result = await createBooking({
            resourceId: resourceId,
            startTime: startDateTime,
            endTime: endDateTime,
            purpose: purpose || 'No purpose specified'
        });
        
        console.log('✅ Booking created successfully:', result.data);
        
        // Show success message
        successDiv.textContent = `Booking confirmed! Booking ID: ${result.data.bookingId}`;
        successDiv.classList.remove('hidden');
        
        // Reset form
        event.target.reset();
        
        // Hide modal after delay
        setTimeout(() => {
            hideBookingForm();
        }, 2000);
        
    } catch (error) {
        console.error('❌ Booking error:', error);
        
        // Show user-friendly error message
        let errorMessage = 'Failed to create booking. Please try again.';
        
        if (error.code === 'functions/permission-denied') {
            errorMessage = 'You do not have permission to book resources.';
        } else if (error.code === 'functions/invalid-argument') {
            errorMessage = error.message || 'Invalid booking data provided.';
        } else if (error.message.includes('overlap') || error.message.includes('conflict')) {
            errorMessage = 'This time slot is already booked. Please choose a different time.';
        }
        
        errorDiv.textContent = errorMessage;
        errorDiv.classList.remove('hidden');
        
    } finally {
        // Re-enable submit button
        submitBtn.textContent = 'Confirm Booking';
        submitBtn.disabled = false;
    }
}

/**
 * View detailed information about a resource
 */
export async function viewResourceDetails(resourceId) {
    try {
        const resourceDoc = await getDoc(doc(db, 'resources', resourceId));
        
        if (!resourceDoc.exists()) {
            alert('Resource not found');
            return;
        }
        
        const resource = resourceDoc.data();
        
        // Create detailed view (you can enhance this with a modal)
        const details = `
Resource Details:
• Name: ${resource.name || 'N/A'}
• Type: ${resource.type || 'N/A'}
• Location: ${resource.location || 'N/A'}
• Capacity: ${resource.capacity || 'N/A'}
• Status: ${resource.status || 'N/A'}
• Description: ${resource.description || 'N/A'}
        `;
        
        alert(details);
        
    } catch (error) {
        console.error('Error fetching resource details:', error);
        alert('Failed to load resource details');
    }
}

/**
 * Join waitlist for a fully booked resource
 */
export async function joinResourceWaitlist(resourceId, resourceName) {
    if (!auth.currentUser) {
        alert('You must be logged in to join a waitlist');
        return;
    }

    if (!currentUserData) {
        alert('User data not available. Please refresh and try again.');
        return;
    }

    try {
        // Show confirmation dialog
        const confirmed = confirm(`Join the waitlist for "${resourceName}"?\n\nYou will be notified when this resource becomes available.`);
        if (!confirmed) {
            return;
        }

        // Call Firebase Function to join waitlist
        const joinWaitlist = httpsCallable(functions, 'joinWaitlist');
        const result = await joinWaitlist({
            resourceId: resourceId,
            resourceName: resourceName
        });

        console.log('✅ Successfully joined waitlist:', result.data);

        // Show success message
        alert(`Successfully joined waitlist for "${resourceName}"!\n\nPosition: ${result.data.position}\nYou will be notified when the resource becomes available.`);

    } catch (error) {
        console.error('❌ Error joining waitlist:', error);
        
        let errorMessage = 'Failed to join waitlist. Please try again.';
        
        if (error.code === 'functions/permission-denied') {
            errorMessage = 'You do not have permission to join waitlists.';
        } else if (error.code === 'functions/already-exists') {
            errorMessage = 'You are already on the waitlist for this resource.';
        } else if (error.message) {
            errorMessage = error.message;
        }
        
        alert(errorMessage);
    }
}

/**
 * Trigger analytics calculation manually (Staff only)
 */
export async function triggerAnalytics() {
    if (!auth.currentUser) {
        alert('You must be logged in to generate analytics');
        return;
    }

    if (!currentUserData || currentUserData.role !== 'staff') {
        alert('Only staff members can generate analytics');
        return;
    }

    try {
        const confirmed = confirm('Generate platform analytics?\n\nThis will calculate RFM analysis, engagement scores, and platform metrics for all users.');
        if (!confirmed) {
            return;
        }

        // Show loading state
        const originalText = event.target.textContent;
        event.target.textContent = '⏳ Generating...';
        event.target.disabled = true;

        // Call Firebase Function
        const triggerAnalyticsFunction = httpsCallable(functions, 'triggerAnalytics');
        const result = await triggerAnalyticsFunction();

        console.log('✅ Analytics generated successfully:', result.data);

        // Show results in a more detailed alert
        const analytics = result.data;
        const alert_message = `✅ Analytics Generated Successfully!

📊 Platform Overview:
• Total Users: ${analytics.userCount}
• Active Users: ${analytics.platformMetrics.activeUsers}
• Engagement Rate: ${analytics.platformMetrics.userEngagementRate}%
• Resource Utilization: ${analytics.platformMetrics.resourceUtilization}%
• Budget Approval Rate: ${analytics.platformMetrics.budgetApprovalRate}%
• Simulated NPS Score: ${analytics.platformMetrics.simulatedNPS}

🏆 Top Engaged Users:
${analytics.topUsers.map((user, index) => 
`${index + 1}. ${user.userName} (${user.engagementScore}/100) - ${user.rfmSegment}`
).join('\n')}

📈 Recent Activity (30 days):
• Bookings: ${analytics.platformMetrics.totalBookings}
• Budget Requests: ${analytics.platformMetrics.totalBudgetRequests}
• Waitlist Entries: ${analytics.platformMetrics.totalWaitlistEntries}
• Budget Requested: ₹${analytics.platformMetrics.totalBudgetRequested}
• Budget Approved: ₹${analytics.platformMetrics.totalBudgetApproved}`;

        alert(alert_message);

    } catch (error) {
        console.error('❌ Error generating analytics:', error);
        
        let errorMessage = 'Failed to generate analytics. Please try again.';
        
        if (error.code === 'functions/permission-denied') {
            errorMessage = 'You do not have permission to generate analytics.';
        } else if (error.message) {
            errorMessage = error.message;
        }
        
        alert(errorMessage);
    } finally {
        // Reset button state
        if (event.target) {
            event.target.textContent = originalText;
            event.target.disabled = false;
        }
    }
}

/**
 * Initialize the app when user is authenticated
 */
export function initializeApp(user, userData) {
    currentUser = user;
    currentUserData = userData;
    
    console.log('🚀 Initializing app for user:', user.email);
    console.log('👤 User role:', userData?.role || 'No role found');
    
    // Load resources
    displayResources();
    
    // Initialize role-based UI
    initializeRoleBasedUI(userData);
}

/**
 * Initialize UI based on user role
 */
function initializeRoleBasedUI(userData) {
    const userRole = userData?.role;
    
    // Show/hide budget request form based on role
    const budgetRequestSection = document.getElementById('budget-request-section');
    const staffDashboardSection = document.getElementById('staff-dashboard-section');
    
    if (userRole === 'club_head') {
        console.log('🏛️ Club head detected - enabling budget request functionality');
        if (budgetRequestSection) {
            budgetRequestSection.classList.remove('hidden');
        }
        if (staffDashboardSection) {
            staffDashboardSection.classList.add('hidden');
        }
        showClubHeadFeatures();
    } else if (userRole === 'staff') {
        console.log('�‍💼 Staff member detected - enabling admin dashboard');
        if (budgetRequestSection) {
            budgetRequestSection.classList.add('hidden');
        }
        if (staffDashboardSection) {
            staffDashboardSection.classList.remove('hidden');
        }
        showStaffFeatures();
    } else {
        console.log('�👨‍🎓 Regular user - hiding privileged features');
        if (budgetRequestSection) {
            budgetRequestSection.classList.add('hidden');
        }
        if (staffDashboardSection) {
            staffDashboardSection.classList.add('hidden');
        }
    }
}

/**
 * Show features specific to club heads
 */
function showClubHeadFeatures() {
    // Add any additional club head specific features here
    console.log('✨ Club head features activated');
}

/**
 * Show features specific to staff members
 */
function showStaffFeatures() {
    console.log('🔧 Staff features activated');
    // Load pending budget requests
    loadPendingBudgetRequests();
}

/**
 * Show budget request form
 */
export function showBudgetRequestForm() {
    const modal = document.getElementById('budget-request-modal');
    
    if (!modal) {
        console.error('Budget request modal not found');
        return;
    }

    // Reset form
    document.getElementById('budget-request-form').reset();
    document.getElementById('budget-request-error').classList.add('hidden');
    document.getElementById('budget-request-success').classList.add('hidden');
    
    // Show modal
    modal.classList.remove('hidden');
}

/**
 * Hide budget request form
 */
export function hideBudgetRequestForm() {
    const modal = document.getElementById('budget-request-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

/**
 * Submit budget request
 */
export async function submitBudgetRequest(event) {
    event.preventDefault();
    
    const submitBtn = document.getElementById('submit-budget-request-btn');
    const errorDiv = document.getElementById('budget-request-error');
    const successDiv = document.getElementById('budget-request-success');
    
    // Get form data
    const formData = new FormData(event.target);
    const eventName = formData.get('eventName');
    const eventDescription = formData.get('eventDescription');
    const requestedAmount = parseFloat(formData.get('requestedAmount'));
    const eventDate = formData.get('eventDate');
    const category = formData.get('category');
    const justification = formData.get('justification');
    
    // Reset messages
    errorDiv.classList.add('hidden');
    successDiv.classList.add('hidden');
    
    // Validate form
    if (!eventName || !eventDescription || !requestedAmount || !eventDate || !category) {
        errorDiv.textContent = 'Please fill in all required fields';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    if (requestedAmount <= 0) {
        errorDiv.textContent = 'Requested amount must be greater than 0';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    if (new Date(eventDate) < new Date()) {
        errorDiv.textContent = 'Event date cannot be in the past';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    // Check if user is authenticated and has proper role
    if (!auth.currentUser) {
        errorDiv.textContent = 'You must be logged in to submit budget requests';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    if (currentUserData?.role !== 'club_head') {
        errorDiv.textContent = 'Only club heads can submit budget requests';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    try {
        // Disable submit button
        submitBtn.textContent = 'Submitting Request...';
        submitBtn.disabled = true;
        
        // Call Firebase Function
        const requestBudget = httpsCallable(functions, 'requestBudget');
        const result = await requestBudget({
            eventName: eventName,
            eventDescription: eventDescription,
            requestedAmount: requestedAmount,
            eventDate: eventDate,
            category: category,
            justification: justification || 'No additional justification provided'
        });
        
        console.log('✅ Budget request submitted successfully:', result.data);
        
        // Show success message
        successDiv.textContent = `Budget request submitted successfully! Request ID: ${result.data.requestId}`;
        successDiv.classList.remove('hidden');
        
        // Reset form
        event.target.reset();
        
        // Hide modal after delay
        setTimeout(() => {
            hideBudgetRequestForm();
        }, 3000);
        
    } catch (error) {
        console.error('❌ Budget request error:', error);
        
        // Show user-friendly error message
        let errorMessage = 'Failed to submit budget request. Please try again.';
        
        if (error.code === 'functions/permission-denied') {
            errorMessage = 'You do not have permission to submit budget requests. Only club heads can submit requests.';
        } else if (error.code === 'functions/invalid-argument') {
            errorMessage = error.message || 'Invalid request data provided.';
        } else if (error.message) {
            errorMessage = error.message;
        }
        
        errorDiv.textContent = errorMessage;
        errorDiv.classList.remove('hidden');
        
    } finally {
        // Re-enable submit button
        submitBtn.textContent = 'Submit Request';
        submitBtn.disabled = false;
    }
}

/**
 * Load pending budget requests for staff dashboard
 */
export async function loadPendingBudgetRequests() {
    const requestsContainer = document.getElementById('pending-requests-container');
    const requestsCountEl = document.getElementById('pending-requests-count');
    
    if (!requestsContainer) {
        console.error('Pending requests container not found');
        return;
    }

    try {
        // Show loading state
        requestsContainer.innerHTML = `
            <div class="flex justify-center items-center py-8">
                <div class="text-gray-500">Loading pending requests...</div>
            </div>
        `;

        // Fetch pending budget requests from Firestore
        const requestsRef = collection(db, 'budgetRequests');
        const pendingQuery = query(
            requestsRef, 
            where('status', '==', 'pending'),
            orderBy('createdAt', 'desc')
        );
        const snapshot = await getDocs(pendingQuery);

        // Update count
        if (requestsCountEl) {
            requestsCountEl.textContent = snapshot.docs.length;
        }

        if (snapshot.empty) {
            requestsContainer.innerHTML = `
                <div class="text-center py-8">
                    <div class="text-gray-500 mb-4">No pending requests</div>
                    <p class="text-sm text-gray-400">All budget requests have been reviewed.</p>
                </div>
            `;
            return;
        }

        // Clear loading state
        requestsContainer.innerHTML = '';

        // Display each request as a card
        snapshot.docs.forEach(docSnap => {
            const request = docSnap.data();
            const requestId = docSnap.id;
            
            const requestCard = createBudgetRequestCard(requestId, request);
            requestsContainer.appendChild(requestCard);
        });

        console.log(`✅ Loaded ${snapshot.docs.length} pending budget requests`);

    } catch (error) {
        console.error('Error loading pending requests:', error);
        requestsContainer.innerHTML = `
            <div class="text-center py-8">
                <div class="text-red-500 mb-2">Error loading requests</div>
                <p class="text-sm text-gray-500">${error.message}</p>
                <button onclick="loadPendingBudgetRequests()" class="mt-3 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">
                    Try Again
                </button>
            </div>
        `;
    }
}

/**
 * Create a budget request card for staff review
 */
function createBudgetRequestCard(requestId, request) {
    const card = document.createElement('div');
    card.className = 'bg-white border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow';
    card.id = `request-${requestId}`;
    
    // Format date
    const submittedDate = request.submittedAt?.toDate?.() || new Date(request.submittedAt);
    const eventDate = request.eventDate?.toDate?.() || new Date(request.eventDate);
    
    // Determine priority color
    const priorityColors = {
        'high': 'bg-red-100 text-red-800',
        'normal': 'bg-blue-100 text-blue-800',
        'low': 'bg-gray-100 text-gray-800'
    };
    const priorityClass = priorityColors[request.priority] || priorityColors['normal'];
    
    card.innerHTML = `
        <div class="flex justify-between items-start mb-4">
            <div>
                <h3 class="text-lg font-semibold text-gray-900">${request.eventName || 'Unnamed Event'}</h3>
                <p class="text-sm text-gray-600">by ${request.submitterName || request.submitterEmail}</p>
            </div>
            <div class="text-right">
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${priorityClass}">
                    ${request.priority || 'Normal'} Priority
                </span>
                <p class="text-sm text-gray-500 mt-1">₹${request.requestedAmount?.toLocaleString() || '0'}</p>
            </div>
        </div>
        
        <div class="space-y-3 mb-4">
            <div>
                <p class="text-sm font-medium text-gray-700">Description:</p>
                <p class="text-sm text-gray-600">${request.eventDescription || 'No description provided'}</p>
            </div>
            
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div>
                    <span class="font-medium text-gray-700">Category:</span>
                    <span class="text-gray-600 ml-1">${request.category || 'N/A'}</span>
                </div>
                <div>
                    <span class="font-medium text-gray-700">Event Date:</span>
                    <span class="text-gray-600 ml-1">${eventDate.toLocaleDateString()}</span>
                </div>
                <div>
                    <span class="font-medium text-gray-700">Submitted:</span>
                    <span class="text-gray-600 ml-1">${submittedDate.toLocaleDateString()}</span>
                </div>
            </div>
            
            ${request.justification ? `
                <div>
                    <p class="text-sm font-medium text-gray-700">Justification:</p>
                    <p class="text-sm text-gray-600">${request.justification}</p>
                </div>
            ` : ''}
            
            <div class="text-sm">
                <span class="font-medium text-gray-700">Club:</span>
                <span class="text-gray-600 ml-1">${request.clubName || 'Not specified'}</span>
                <span class="font-medium text-gray-700 ml-4">Department:</span>
                <span class="text-gray-600 ml-1">${request.department || 'Not specified'}</span>
            </div>
        </div>
        
        <div class="flex justify-between items-center pt-4 border-t border-gray-200">
            <div class="text-sm text-gray-500">
                Request ID: ${requestId.substring(0, 8)}...
            </div>
            <div class="flex space-x-3">
                <button 
                    onclick="reviewBudgetRequestAction('${requestId}', 'rejected')" 
                    class="px-4 py-2 border border-red-300 text-red-700 rounded-md hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500 transition-colors"
                >
                    Reject
                </button>
                <button 
                    onclick="reviewBudgetRequestAction('${requestId}', 'approved')" 
                    class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 transition-colors"
                >
                    Approve
                </button>
            </div>
        </div>
    `;
    
    return card;
}

/**
 * Review budget request (approve or reject)
 */
export async function reviewBudgetRequestAction(requestId, decision) {
    if (!requestId || !decision) {
        console.error('Missing requestId or decision');
        return;
    }

    // Confirm action
    const actionText = decision === 'approved' ? 'approve' : 'reject';
    const confirmed = confirm(`Are you sure you want to ${actionText} this budget request?`);
    
    if (!confirmed) {
        return;
    }

    try {
        // Disable buttons for this request
        const requestCard = document.getElementById(`request-${requestId}`);
        if (requestCard) {
            const buttons = requestCard.querySelectorAll('button');
            buttons.forEach(btn => {
                btn.disabled = true;
                btn.textContent = btn.textContent === 'Approve' ? 'Processing...' : 'Processing...';
            });
        }

        // Call Firebase Function
        const reviewBudgetRequest = httpsCallable(functions, 'reviewBudgetRequest');
        const result = await reviewBudgetRequest({
            requestId: requestId,
            decision: decision,
            reviewComments: '' // Could add a prompt for comments in the future
        });

        console.log(`✅ Budget request ${actionText}ed successfully:`, result.data);

        // Show success message
        if (requestCard) {
            const successBanner = document.createElement('div');
            successBanner.className = `p-3 mb-4 border-l-4 ${decision === 'approved' ? 'bg-green-50 border-green-400 text-green-700' : 'bg-red-50 border-red-400 text-red-700'}`;
            successBanner.innerHTML = `
                <p class="font-medium">Request ${decision === 'approved' ? 'Approved' : 'Rejected'}</p>
                <p class="text-sm">The decision has been saved and the submitter will be notified.</p>
            `;
            requestCard.insertBefore(successBanner, requestCard.firstChild);
            
            // Remove the request from the pending list after a delay
            setTimeout(() => {
                requestCard.style.transition = 'opacity 0.5s';
                requestCard.style.opacity = '0.5';
                setTimeout(() => {
                    requestCard.remove();
                    // Reload the list to update counts
                    loadPendingBudgetRequests();
                }, 500);
            }, 2000);
        }

    } catch (error) {
        console.error(`❌ Error ${actionText}ing budget request:`, error);
        
        // Show error message
        let errorMessage = `Failed to ${actionText} request. Please try again.`;
        
        if (error.code === 'functions/permission-denied') {
            errorMessage = 'You do not have permission to review budget requests.';
        } else if (error.message) {
            errorMessage = error.message;
        }
        
        alert(errorMessage);
        
        // Re-enable buttons
        if (requestCard) {
            const buttons = requestCard.querySelectorAll('button');
            buttons.forEach(btn => {
                btn.disabled = false;
                btn.textContent = btn.textContent.includes('Processing') ? 
                    (btn.textContent.includes('Approve') ? 'Approve' : 'Reject') : btn.textContent;
            });
        }
    }
}

// Make functions available globally for onclick handlers
window.showBookingForm = showBookingForm;
window.hideBookingForm = hideBookingForm;
window.submitBooking = submitBooking;
window.viewResourceDetails = viewResourceDetails;
window.displayResources = displayResources;
window.showBudgetRequestForm = showBudgetRequestForm;
window.hideBudgetRequestForm = hideBudgetRequestForm;
window.submitBudgetRequest = submitBudgetRequest;
window.loadPendingBudgetRequests = loadPendingBudgetRequests;
window.reviewBudgetRequestAction = reviewBudgetRequestAction;