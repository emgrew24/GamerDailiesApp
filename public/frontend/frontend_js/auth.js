// This is where different forms of authentication are being requested.
// It is split into the requests from the sign_up page (new users) 
// and the sign_in page (existing users).


// Disclaimer!!!!!! - a lot of this has to be reworked to make it fit into
// the systems I have planned now but it'll be ok in the end


// Cache the API URL to avoid multiple asks
let cached;

async function getConfig(){
    if(!cached) cached = await window.config.get();
    return cached;
};

async function apiFetch(path, options ={}) {
    const { apiBase, token } = await getConfig();
    return fetch(`${apiBase}${path}`, {
        ...options,
        headers: { 'x-api-token': token, 'Content-Type': 'application/json', ...options.headers },
    });
};

// -------------------------------------------------------
// == Register ===========================================

// Grab the register section (this will be null on the login page)
const registerForm = document.getElementById('registerForm');
if(registerForm){
    registerForm.addEventListener('submit', async (e) => {
        // Prevent page refresh on form submit
        e.preventDefault();

        console.log('[registerForm] - Submit btn clicked!');   // remove

        // Read the user-entered values and ensure they are valid
        const email = document.getElementById('email').value;
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;

        // Write the validation checks for the values before POST

        // [ checks here ]

        // console.log('[registerForm] - Attempting to register...');    // remove

        try{
            // Send a POST request to /api/users/register with the data
            const res = await apiFetch('/api/users/register', {
                method: 'POST',
                body: JSON.stringify({ email, username, password }),
            });

            // Parse JSON res body
            const data = await res.json();

            // If registration fails, keep user on page to try again
            if(!res.ok){
                // Show error message returned from server
                console.log('[REGISTER] - Registration failed');
                document.getElementById('errorMsg').textContent = data.message || 'Registration failed';
                return
            };

            // If registration is successful, redirect the user to the dashboard
            document.getElementById('successMsg').textContent = 'Registered successfuly! Redirecting to dashboard...';
            setTimeout(() => window.location.href = 'dashboard.html', 1500);
            
        }catch (err) {
            // Message shows if fetch failed
            console.log('[REGISTER] - Could not connect to server: ', err.message);
            document.getElementById('errorMsg').textContent = 'Could not connect to server';
        };
    });

}



// -------------------------------------------------------
// == Login ==============================================

// Grab the login section (this will be null on the register page)
const loginForm = document.getElementById('loginForm');
if(loginForm){
    loginForm.addEventListener('submit', async (e) => {
        // Prevent page refresh on form submit
        e.preventDefault();

        // Read the user-entered values and ensure they are valid
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;

        // Write the validation checks for the values

        // [ checks here ]

        try{
            // Send a POST request to /api/users/login with the email and password
            const res = await apiFetch('/api/users/login', {
                method: 'POST',
                body: JSON.stringify({ email, password }),
            });

            // Parse JSON body
            const data = await res.json();

            // If login fails, keep user on page to try again
            // ++ Keep track of failed login attempts !!!!! (add this later)
            if(!res.ok){
                // Show error message returned from server
                console.log('[LOGIN] - Login failed');
                document.getElementById('errorMsg').textContent = data.message || 'Login failed';
                return
            };

            // If login is successful, redirect the user to their dashboard
            // and set a session token
            console.log('[LOGIN] - Login Successful');

            localStorage.setItem('token', data.token);

            window.location.href = 'dashboard.html';

        } catch (err) {
            // Message shows if fetch failed - indicates potential backend issue
            console.log('[LOGIN] - Could not connect to server: ', err.message);
            document.getElementById('errorMsg').textContent = 'Could not connect to server';
        }

    });
}