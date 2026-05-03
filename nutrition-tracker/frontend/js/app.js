let macroChart = null;
let trendChart = null;
let isLoginMode = true;

// Initialize App
document.addEventListener('DOMContentLoaded', async () => {
    setGreeting();
    setupAuthForm();
    setupForm();
    setupTabs();
    
    document.getElementById('logoutBtn').addEventListener('click', () => {
        API.logout();
        showAuthModal();
        renderDashboard([]); // clear dashboard
    });

    if (!localStorage.getItem('authToken')) {
        showAuthModal();
    } else {
        await tryLoadData();
    }
});

function showAuthModal() {
    document.getElementById('authOverlay').classList.add('active');
}

function hideAuthModal() {
    document.getElementById('authOverlay').classList.remove('active');
    document.getElementById('authForm').reset();
}

function setupTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // Remove active class from all buttons and contents
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));

            // Add active class to clicked button
            btn.classList.add('active');

            // Show corresponding tab content
            const targetId = btn.getAttribute('data-tab');
            const targetContent = document.getElementById(targetId);
            if (targetContent) {
                targetContent.classList.add('active');
            }
        });
    });
}

function setupAuthForm() {
    const authForm = document.getElementById('authForm');
    const toggleBtn = document.getElementById('authToggleBtn');
    
    toggleBtn.addEventListener('click', () => {
        isLoginMode = !isLoginMode;
        document.getElementById('authTitle').textContent = isLoginMode ? 'Welcome Back' : 'Create Account';
        document.getElementById('authSubtitle').textContent = isLoginMode ? 'Please log in to your account.' : 'Sign up to start tracking.';
        document.getElementById('authSubmitBtn').textContent = isLoginMode ? 'Log In' : 'Sign Up';
        document.getElementById('authToggleText').textContent = isLoginMode ? "Don't have an account?" : "Already have an account?";
        toggleBtn.textContent = isLoginMode ? 'Sign Up' : 'Log In';
    });

    authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const user = document.getElementById('username').value;
        const pass = document.getElementById('password').value;
        const btn = document.getElementById('authSubmitBtn');
        const originalText = btn.textContent;
        btn.textContent = 'Please wait...';
        btn.disabled = true;

        try {
            if (isLoginMode) {
                await API.login(user, pass);
                hideAuthModal();
                setGreeting();
                await tryLoadData();
            } else {
                await API.signup(user, pass);
                // auto login after signup
                await API.login(user, pass);
                hideAuthModal();
                setGreeting();
                await tryLoadData();
            }
        } catch (error) {
            alert('Authentication Error: ' + error.message + '\n\nMake sure the Java backend is running!');
        } finally {
            btn.textContent = originalText;
            btn.disabled = false;
        }
    });
}

// Friendly greeting based on time of day
function setGreeting() {
    const hour = new Date().getHours();
    const greetingEl = document.getElementById('greeting');
    
    let username = '';
    const token = localStorage.getItem('authToken');
    if (token) {
        try {
            const decoded = atob(token);
            username = decoded.split(':')[0];
            username = ', ' + username.charAt(0).toUpperCase() + username.slice(1);
        } catch(e) {}
    }

    if (hour < 12) greetingEl.textContent = `Good morning${username}! 🌅`;
    else if (hour < 18) greetingEl.textContent = `Good afternoon${username}! ☀️`;
    else greetingEl.textContent = `Good evening${username}! 🌙`;

    // Set today's date
    const options = { weekday: 'long', month: 'short', day: 'numeric' };
    document.getElementById('currentDate').textContent = new Date().toLocaleDateString('en-US', options);
}

// Local mock database for fallback (per 100g)
const LOCAL_NUTRITION_DB = {
    'apple': { calories: 52, protein: 0.3, carbs: 14, fat: 0.2 },
    'chicken breast': { calories: 165, protein: 31, carbs: 0, fat: 3.6 },
    'rice': { calories: 130, protein: 2.7, carbs: 28, fat: 0.3 },
    'egg': { calories: 155, protein: 13, carbs: 1.1, fat: 11 },
    'banana': { calories: 89, protein: 1.1, carbs: 23, fat: 0.3 },
    'avocado': { calories: 160, protein: 2, carbs: 8.5, fat: 15 },
    'oats': { calories: 389, protein: 16.9, carbs: 66, fat: 6.9 },
    'salmon': { calories: 208, protein: 20, carbs: 0, fat: 13 },
    'broccoli': { calories: 34, protein: 2.8, carbs: 6.6, fat: 0.4 },
    'almonds': { calories: 579, protein: 21, carbs: 22, fat: 50 },
    'potato': { calories: 77, protein: 2, carbs: 17, fat: 0.1 }
};

async function fetchNutritionData(foodName) {
    try {
        const response = await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=DEMO_KEY&query=${encodeURIComponent(foodName)}&pageSize=1`);
        if (!response.ok) throw new Error('API failed');
        const data = await response.json();
        
        if (data.foods && data.foods.length > 0) {
            const food = data.foods[0];
            let protein = 0, carbs = 0, fat = 0, calories = 0;
            
            // Extract from foodNutrients array
            food.foodNutrients.forEach(n => {
                const name = n.nutrientName.toLowerCase();
                if (name.includes('protein')) protein = n.value;
                else if (name.includes('carbohydrate')) carbs = n.value;
                else if (name.includes('lipid (fat)') || name === 'total lipid (fat)') fat = n.value;
                else if (name.includes('energy')) calories = n.value;
            });
            
            return { calories, protein, carbs, fat };
        }
    } catch (err) {
        console.warn("USDA API failed or rate limited, using local fallback", err);
    }

    // Fallback to local DB
    const searchName = foodName.toLowerCase().trim();
    for (const [key, value] of Object.entries(LOCAL_NUTRITION_DB)) {
        if (searchName.includes(key) || key.includes(searchName)) {
            return value;
        }
    }
    
    // Generic fallback if completely unknown
    return { calories: 100, protein: 5, carbs: 10, fat: 5 };
}

// Setup Form Submission
function setupForm() {
    const form = document.getElementById('foodForm');
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const btn = form.querySelector('.submit-btn');
        const originalText = btn.textContent;
        btn.textContent = 'Calculating...';
        btn.disabled = true;

        const nameInput = document.getElementById('foodName').value;
        const qtyInput = parseFloat(document.getElementById('quantity').value);

        try {
            const baseline = await fetchNutritionData(nameInput);
            const ratio = qtyInput / 100.0;
            
            const foodEntry = {
                name: `${nameInput} (${qtyInput}g)`,
                calories: Math.round(baseline.calories * ratio),
                protein: parseFloat((baseline.protein * ratio).toFixed(1)),
                carbs: parseFloat((baseline.carbs * ratio).toFixed(1)),
                fat: parseFloat((baseline.fat * ratio).toFixed(1))
            };

            btn.textContent = 'Saving...';
            try {
                await API.addFood(foodEntry);
                form.reset();
                await tryLoadData();
            } catch (err) {
                if (err.message === 'Unauthorized') {
                    API.logout();
                    showAuthModal();
                } else {
                    console.warn('Backend connection failed, using LocalStorage fallback.');
                    simulateLocalAdd(foodEntry);
                    form.reset();
                }
            }
        } catch (globalErr) {
            alert('An error occurred while calculating macros.');
        } finally {
            btn.textContent = originalText;
            btn.disabled = false;
        }
    });

    const feedbackForm = document.getElementById('feedbackForm');
    if (feedbackForm) {
        feedbackForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const btn = document.getElementById('feedbackSubmitBtn');
            const originalText = btn.textContent;
            btn.textContent = 'Sending...';
            btn.disabled = true;

            const name = document.getElementById('feedbackName').value;
            const message = document.getElementById('feedbackMessage').value;
            const ratingInput = document.querySelector('input[name="rating"]:checked');
            const rating = ratingInput ? parseInt(ratingInput.value) : 0;

            try {
                await API.submitFeedback({ name, message, rating });
                alert('Thank you for your feedback! We appreciate your input.');
                feedbackForm.reset();
            } catch (error) {
                alert('Failed to submit feedback. ' + error.message);
            } finally {
                btn.textContent = originalText;
                btn.disabled = false;
            }
        });
    }
}

async function tryLoadData() {
    try {
        await loadAndRenderData();
        await renderRecommendations();
        await renderAnalytics();
    } catch (e) {
        if (e.message === 'Unauthorized') {
            API.logout();
            showAuthModal();
        }
    }
}

// LocalStorage simulation fallback
function getLocalData() {
    const data = localStorage.getItem('nutritionData');
    return data ? JSON.parse(data) : [];
}

function saveLocalData(data) {
    localStorage.setItem('nutritionData', JSON.stringify(data));
}

function simulateLocalAdd(entry) {
    entry.id = Date.now();
    const currentData = getLocalData();
    currentData.push(entry);
    saveLocalData(currentData);
    renderDashboard(currentData);
}

async function loadAndRenderData() {
    const localData = getLocalData();
    const foods = await API.getTodayFoods();
    
    if (foods.length === 0 && localData.length > 0) {
        // Show LocalStorage data if backend is empty or down
        renderDashboard(localData);
    } else if (foods.length > 0) {
        // Backend overrides local if it has data
        renderDashboard(foods);
    } else {
        renderDashboard([]);
    }
}

function renderDashboard(foods) {
    let totalCals = 0, totalPro = 0, totalCarbs = 0, totalFat = 0;

    const listContainer = document.getElementById('foodList');
    listContainer.innerHTML = '';

    if (foods.length === 0) {
        listContainer.innerHTML = `
            <tr><td colspan="6" class="empty-diary">No foods logged yet.</td></tr>
        `;
    }

    foods.forEach(food => {
        totalCals += food.calories;
        totalPro += food.protein;
        totalCarbs += food.carbs;
        totalFat += food.fat;

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="food-name">${food.name}</td>
            <td class="text-right">${food.calories}</td>
            <td class="text-right">${Math.round(food.protein * 10) / 10}</td>
            <td class="text-right">${Math.round(food.carbs * 10) / 10}</td>
            <td class="text-right">${Math.round(food.fat * 10) / 10}</td>
            <td class="text-right">
                <button class="delete-btn" onclick="deleteEntry(${food.id})" title="Remove meal">✖</button>
            </td>
        `;
        listContainer.appendChild(tr);
    });

    // Update Summary Cards
    document.getElementById('totalCalories').textContent = Math.round(totalCals);
    document.getElementById('totalProtein').textContent = Math.round(totalPro * 10) / 10 + 'g';
    document.getElementById('totalCarbs').textContent = Math.round(totalCarbs * 10) / 10 + 'g';
    document.getElementById('totalFat').textContent = Math.round(totalFat * 10) / 10 + 'g';

    updateProgressBars(totalCals, totalPro, totalCarbs, totalFat);
}

function updateProgressBars(cals, pro, carbs, fat) {
    const TARGETS = { cals: 2000, pro: 150, carbs: 200, fat: 65 };

    const calPct = Math.min((cals / TARGETS.cals) * 100, 100);
    const proPct = Math.min((pro / TARGETS.pro) * 100, 100);
    const carbPct = Math.min((carbs / TARGETS.carbs) * 100, 100);
    const fatPct = Math.min((fat / TARGETS.fat) * 100, 100);

    document.getElementById('calProgress').style.width = `${calPct}%`;
    document.getElementById('proProgress').style.width = `${proPct}%`;
    document.getElementById('carbProgress').style.width = `${carbPct}%`;
    document.getElementById('fatProgress').style.width = `${fatPct}%`;

    if (cals > TARGETS.cals) document.getElementById('calProgress').style.backgroundColor = 'var(--color-danger)';
    else document.getElementById('calProgress').style.backgroundColor = 'var(--color-calories)';
    
    if (pro >= TARGETS.pro) document.getElementById('proProgress').style.backgroundColor = 'var(--color-success)';
    else document.getElementById('proProgress').style.backgroundColor = 'var(--color-protein)';
}

// Global Delete Function
window.deleteEntry = async (id) => {
    try {
        await API.deleteFood(id);
    } catch(e) {
        if (e.message === 'Unauthorized') {
            API.logout();
            showAuthModal();
        } else {
            // Handle LocalStorage fallback deletion
            let localData = getLocalData();
            localData = localData.filter(f => f.id !== id);
            saveLocalData(localData);
        }
    }
    await tryLoadData();
};

const RICH_RECIPE_DB = [
    {
        category: "Meals",
        foodName: "Grilled Lemon Herb Salmon",
        calories: 450, protein: 45, carbs: 10, fat: 22,
        prep: "Marinate salmon in olive oil, lemon juice, and herbs. Grill for 4-5 mins per side until flaky.",
        image: "images/recipe_meal.png"
    },
    {
        category: "Snacks",
        foodName: "Greek Yogurt Berry Bowl",
        calories: 220, protein: 18, carbs: 20, fat: 8,
        prep: "Top plain greek yogurt with fresh mixed berries, a drizzle of honey, and sliced almonds.",
        image: "images/recipe_snack.png"
    },
    {
        category: "Protein Shakes",
        foodName: "Chocolate Peanut Butter Shake",
        calories: 320, protein: 30, carbs: 25, fat: 12,
        prep: "Blend 1 scoop whey, 1 tbsp peanut butter, half banana, and almond milk until smooth.",
        image: "images/recipe_shake.png"
    },
    {
        category: "Desserts",
        foodName: "Dark Chocolate Chia Pudding",
        calories: 280, protein: 10, carbs: 30, fat: 14,
        prep: "Mix chia seeds, almond milk, and cocoa powder. Refrigerate overnight. Top with raspberries.",
        image: "images/recipe_dessert.png"
    }
];

function generateLocalRecommendations() {
    const suggestions = [];
    
    // Pick one from each category for maximum variety
    const getByCategory = (cat) => RICH_RECIPE_DB.filter(r => r.category === cat);
    
    suggestions.push(getByCategory("Meals")[0]);
    suggestions.push(getByCategory("Snacks")[0]);
    suggestions.push(getByCategory("Protein Shakes")[0]);
    suggestions.push(getByCategory("Desserts")[0]);

    return suggestions;
}

async function renderRecommendations() {
    const listContainer = document.getElementById('suggestionList');
    if (!listContainer) return;
    
    listContainer.innerHTML = '';
    let recommendations = await API.getRecommendations();
    
    if (recommendations.length === 0) {
        recommendations = generateLocalRecommendations();
    }
    
    if (recommendations.length === 0) {
        listContainer.innerHTML = `<p style="font-size: 0.9rem; color: var(--text-muted); text-align: center; padding: 1rem;">Log more meals to unlock smart suggestions!</p>`;
        return;
    }

    recommendations.forEach((rec) => {
        const item = document.createElement('div');
        item.className = 'recipe-card';
        
        // Calculate percentages for the macro bars
        const totalMacros = rec.protein + rec.carbs + rec.fat;
        const pPct = totalMacros ? (rec.protein / totalMacros) * 100 : 0;
        const cPct = totalMacros ? (rec.carbs / totalMacros) * 100 : 0;
        const fPct = totalMacros ? (rec.fat / totalMacros) * 100 : 0;

        item.innerHTML = `
            <div class="recipe-image-container">
                <span class="recipe-category">${rec.category || 'Suggestion'}</span>
                <img src="${rec.image || 'images/recipe_meal.png'}" alt="${rec.foodName}" class="recipe-image">
            </div>
            <div class="recipe-content">
                <h4>${rec.foodName}</h4>
                <div class="recipe-nutrition">
                    <div class="recipe-nutrition-header">
                        <span>Nutrition</span>
                        <strong>${rec.calories} kcal</strong>
                    </div>
                    <div class="recipe-macro-bars">
                        <div class="progress-fill rm-pro" style="width: ${pPct}%"></div>
                        <div class="progress-fill rm-carb" style="width: ${cPct}%"></div>
                        <div class="progress-fill rm-fat" style="width: ${fPct}%"></div>
                    </div>
                    <div class="recipe-macro-legend">
                        <div class="rm-leg-pro">Pro <span>${rec.protein}g</span></div>
                        <div class="rm-leg-carb">Carb <span>${rec.carbs}g</span></div>
                        <div class="rm-leg-fat">Fat <span>${rec.fat}g</span></div>
                    </div>
                </div>
                <div class="recipe-prep">
                    <strong>Prep:</strong> ${rec.prep || rec.reason || 'Easy to make.'}
                </div>
                <button class="add-recipe-btn" onclick='addSuggestion(${JSON.stringify(rec).replace(/'/g, "\\'")})'>+ Add to Diary</button>
            </div>
        `;
        listContainer.appendChild(item);
    });
}

window.addSuggestion = async (rec) => {
    try {
        await API.addFood({
            name: rec.foodName,
            calories: rec.calories,
            protein: rec.protein,
            carbs: rec.carbs,
            fat: rec.fat
        });
        await tryLoadData();
    } catch (e) {
        alert("Failed to add suggestion.");
    }
};

async function renderAnalytics() {
    const analyticsContainer = document.querySelector('.analytics-section');
    if (!analyticsContainer) return;

    try {
        const data = await API.getWeeklyAnalytics();
        if (!data) return;

        document.getElementById('avgWeeklyCals').textContent = data.averageDailyCalories;
        document.getElementById('highestCalFoodName').textContent = data.highestCalorieFoodName;
        document.getElementById('highestCalFoodAmount').textContent = data.highestCalorieFoodAmount + ' kcal';

        const ctx = document.getElementById('trendChart').getContext('2d');
        
        const labels = data.dailyTrends.map(d => d.date);
        const proteinData = data.dailyTrends.map(d => d.protein);
        const carbsData = data.dailyTrends.map(d => d.carbs);
        const fatData = data.dailyTrends.map(d => d.fat);

        if (trendChart) {
            trendChart.destroy();
        }

        trendChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Protein (g)',
                        data: proteinData,
                        backgroundColor: '#34d399',
                        borderRadius: 4
                    },
                    {
                        label: 'Carbs (g)',
                        data: carbsData,
                        backgroundColor: '#fbbf24',
                        borderRadius: 4
                    },
                    {
                        label: 'Fat (g)',
                        data: fatData,
                        backgroundColor: '#f87171',
                        borderRadius: 4
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: {
                        stacked: true,
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                        ticks: { color: '#94a3b8', font: { family: 'Outfit' } }
                    },
                    y: {
                        stacked: true,
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                        ticks: { color: '#94a3b8', font: { family: 'Outfit' } }
                    }
                },
                plugins: {
                    legend: {
                        position: 'top',
                        labels: { color: '#f8fafc', font: { family: 'Outfit' } }
                    }
                }
            }
        });
    } catch (e) {
        console.warn("Analytics could not be loaded.");
    }
}
