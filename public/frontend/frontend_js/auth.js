// This is where different forms of authentication are being requested.
// It is split into the requests from the sign_up page (new users) 
// and the sign_in page (existing users).


// Disclaimer!!!!!! - a lot of this has to be reworked to make it fit into
// the systems I have planned now but it'll be ok in the end

// -------------------------------------------------------
// == Register ===========================================

// Grab the register section (this will be null on the login page)
const registerForm = document.getElementById('registerForm');
if(registerForm){
    registerForm.addEventListener('submit', async (e) => {
        // Prevent page refresh on form submit
        e.preventDefault();

        // Read the user-entered values and ensure they are valid
        const email = document.getElementById('email').value;
        const name = document.getElementById('name').value;
        const password = document.getElementById('password').value;

        // Write the validation checks for the values

        // +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
        // THIS IS NOT ABLE TO BE TESTED YET
        // NEED TO SET UP API LINK AND ROUTING STILL
        try{
            // Send a POST request to [route link] with the data
            const res = await fetch(`${API_URL}/users/register`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({email, name, password})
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
        const name = document.getElementById('name').value;
        const password = document.getElementById('password').value;

        // Write the validation checks for the values

        // +++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++
        // THIS IS NOT ABLE TO BE TESTED YET
        // NEED TO SET UP API LINK AND ROUTING STILL
        try{
            // Send a POST request to [route link] with the username/email and password
            const res = await fetch(`${API_URL}/users/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json'},
                body: JSON.stringify({ email, name, password })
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