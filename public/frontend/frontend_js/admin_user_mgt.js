// This is the code for the admin user management page.
// It lets an admin view, search, add, edit, and delete users.
// (apiFetch and getStoredUser come from common.js)

// Wrapped in a function so the names here can't clash with the ones in common.js
(() => {

    // -- Page Guard -------------------------------------------------------
    // Only admins belong here. (This just keeps normal users out of the page -
    // the backend is what actually refuses to do admin things for non-admins)
    const currentUser = getStoredUser();
    if(!currentUser || !currentUser.isAdmin){
        window.location.replace('../profile_select.html');
        return;
    };


    // -- Page Elements ----------------------------------------------------
    const tableBody = document.getElementById('userTableBody');
    const resultCount = document.getElementById('resultCount');
    const pageAlert = document.getElementById('pageAlert');

    const searchForm = document.getElementById('searchForm');
    const searchInput = document.getElementById('searchInput');
    const clearSearchBtn = document.getElementById('clearSearchBtn');

    const addModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('addUserModal'));
    const editModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('editUserModal'));
    const deleteModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('deleteUserModal'));

    // The users currently shown in the table (id -> user), used when clicking edit/delete
    let usersById = new Map();
    // The user being deleted while the confirm window is open
    let userToDelete = null;
    // The search currently applied (so the table can refresh with it after a change)
    let currentSearch = '';
    let alertTimer = null;


    // -- Helpers ----------------------------------------------------------

    // Stops usernames/emails from being treated as HTML when they're put on the page
    function escapeHtml(text){
        const div = document.createElement('div');
        div.textContent = text ?? '';
        return div.innerHTML;
    };

    // Show a message at the top of the page for a few seconds
    function showAlert(message, type = 'success'){
        clearTimeout(alertTimer);
        pageAlert.className = `alert alert-${type}`;
        pageAlert.textContent = message;
        alertTimer = setTimeout(() => pageAlert.classList.add('d-none'), 5000);
    };

    // Send a request to the admin API and read the JSON reply
    // Returns { res, data }. Throws if the server couldn't be reached
    async function adminFetch(path, options = {}){
        const res = await apiFetch(`/api/admin${path}`, options);

        // Token expired or invalid -> back to login
        if(res.status === 401){
            sessionStorage.removeItem('user');
            stopNotifications();
            window.location.replace('../login.html');
            throw new Error('Not authorized');
        };

        const data = await res.json().catch(() => ({}));
        return { res, data };
    };


    // -- View / Search Users ------------------------------------------------

    async function loadUsers(search = ''){
        currentSearch = search;
        const query = search ? `?search=${encodeURIComponent(search)}` : '';

        try{
            const { res, data } = await adminFetch(`/users${query}`);

            if(!res.ok){
                tableBody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-4">${escapeHtml(data.message || 'Could not load users')}</td></tr>`;
                resultCount.textContent = '';
                return;
            };

            renderUsers(data);
        } catch (err) {
            if(err.message === 'Not authorized') return;
            console.log('[ADMIN] - Could not connect to server: ', err.message);
            tableBody.innerHTML = '<tr><td colspan="5" class="text-center text-danger py-4">Could not connect to server</td></tr>';
            resultCount.textContent = '';
        }
    };

    function renderUsers(users){
        usersById = new Map(users.map(user => [user.id, user]));

        // Result text above the table
        const total = users.length;
        const noun = total === 1 ? 'user' : 'users';
        resultCount.textContent = currentSearch
            ? `${total} ${noun} found for "${currentSearch}"`
            : `${total} ${noun}`;

        if(total === 0){
            tableBody.innerHTML = '<tr><td colspan="5" class="text-center py-4">No users found</td></tr>';
            return;
        };

        tableBody.innerHTML = users.map(user => {
            const isYou = user.id === currentUser.id;

            return `
                <tr>
                    <td class="ps-4">${user.id}</td>
                    <td class="admin-cell">
                        ${escapeHtml(user.username)}
                        ${isYou ? '<span class="badge text-bg-secondary ms-1">You</span>' : ''}
                    </td>
                    <td class="admin-cell">${escapeHtml(user.email)}</td>
                    <td>${user.isAdmin ? '<span class="badge text-bg-info">Admin</span>' : 'User'}</td>
                    <td class="text-end pe-4">
                        <button type="button" class="btn btn-light border border-dark rounded-circle admin-action me-1"
                                data-action="edit" data-id="${user.id}"
                                aria-label="Edit ${escapeHtml(user.username)}" title="Edit">
                            <i class="bi bi-pencil-fill"></i>
                        </button>
                        <button type="button" class="btn btn-danger rounded-circle admin-action"
                                data-action="delete" data-id="${user.id}"
                                aria-label="Delete ${escapeHtml(user.username)}" title="${isYou ? "You can't delete yourself" : 'Delete'}"
                                ${isYou ? 'disabled' : ''}>
                            <i class="bi bi-trash-fill"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    };

    searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const search = searchInput.value.trim();
        clearSearchBtn.classList.toggle('d-none', !search);
        loadUsers(search);
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        clearSearchBtn.classList.add('d-none');
        loadUsers('');
    });


    // -- Table Buttons (edit / delete) ---------------------------------------
    // One listener for the whole table so it keeps working after the table redraws
    tableBody.addEventListener('click', (e) => {
        const button = e.target.closest('button[data-action]');
        if(!button) return;

        const user = usersById.get(Number(button.dataset.id));
        if(!user) return;

        if(button.dataset.action === 'edit') openEditModal(user);
        if(button.dataset.action === 'delete') openDeleteModal(user);
    });


    // -- Add User -------------------------------------------------------------
    const addForm = document.getElementById('addUserForm');
    const addError = document.getElementById('addUserError');
    const addSubmit = document.getElementById('addUserSubmit');

    document.getElementById('addUserBtn').addEventListener('click', () => {
        addForm.reset();
        addError.textContent = '';
        addModal.show();
    });

    addForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        addError.textContent = '';
        addSubmit.disabled = true;

        const email = document.getElementById('addEmail').value;
        const username = document.getElementById('addUsername').value;
        const password = document.getElementById('addPassword').value;

        try{
            const { res, data } = await adminFetch('/users', {
                method: 'POST',
                body: JSON.stringify({ email, username, password }),
            });

            if(!res.ok){
                addError.textContent = data.message || 'Could not create user';
                return;
            };

            addModal.hide();
            showAlert(`User "${data.username}" was created`);
            loadUsers(currentSearch);
        } catch (err) {
            if(err.message !== 'Not authorized') addError.textContent = 'Could not connect to server';
        } finally {
            addSubmit.disabled = false;
        }
    });


    // -- Edit User ------------------------------------------------------------
    const editForm = document.getElementById('editUserForm');
    const editError = document.getElementById('editUserError');
    const editSubmit = document.getElementById('editUserSubmit');

    function openEditModal(user){
        editError.textContent = '';
        document.getElementById('editId').value = user.id;
        document.getElementById('editEmail').value = user.email;
        document.getElementById('editUsername').value = user.username;
        editModal.show();
    };

    editForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        editError.textContent = '';
        editSubmit.disabled = true;

        const id = document.getElementById('editId').value;
        const email = document.getElementById('editEmail').value;
        const username = document.getElementById('editUsername').value;

        try{
            const { res, data } = await adminFetch(`/users/${id}`, {
                method: 'PUT',
                body: JSON.stringify({ email, username }),
            });

            if(!res.ok){
                editError.textContent = data.message || 'Could not save changes';
                return;
            };

            // If the admin edited themselves, keep the saved session info current
            if(data.id === currentUser.id){
                const stored = getStoredUser();
                sessionStorage.setItem('user', JSON.stringify({ ...stored, username: data.username, email: data.email }));
            };

            editModal.hide();
            showAlert(`User "${data.username}" was updated`);
            loadUsers(currentSearch);
        } catch (err) {
            if(err.message !== 'Not authorized') editError.textContent = 'Could not connect to server';
        } finally {
            editSubmit.disabled = false;
        }
    });


    // -- Delete User ----------------------------------------------------------
    const deleteError = document.getElementById('deleteUserError');
    const deleteConfirm = document.getElementById('deleteUserConfirm');

    function openDeleteModal(user){
        userToDelete = user;
        deleteError.textContent = '';
        document.getElementById('deleteUserName').textContent = user.username;
        deleteModal.show();
    };

    deleteConfirm.addEventListener('click', async () => {
        if(!userToDelete) return;

        deleteError.textContent = '';
        deleteConfirm.disabled = true;

        try{
            const { res, data } = await adminFetch(`/users/${userToDelete.id}`, { method: 'DELETE' });

            if(!res.ok){
                deleteError.textContent = data.message || 'Could not delete user';
                return;
            };

            deleteModal.hide();
            showAlert(`User "${userToDelete.username}" was deleted`);
            userToDelete = null;
            loadUsers(currentSearch);
        } catch (err) {
            if(err.message !== 'Not authorized') deleteError.textContent = 'Could not connect to server';
        } finally {
            deleteConfirm.disabled = false;
        }
    });


    // -- Log Out ----------------------------------------------------------------
    // (common.js's logout() uses a path that only works from the main pages folder,
    // so the admin pages do their own)
    document.getElementById('adminLogoutBtn').addEventListener('click', () => {
        sessionStorage.removeItem('user');
        stopNotifications();
        window.location.replace('../profile_select.html');
    });


    // -- Start ----------------------------------------------------------------
    loadUsers();

})();