const API_URL = 'http://localhost:3000/api/auth';
let token = '';

async function testAuth() {
    console.log('--- Auth Tests ---');

    // 1. Successful registration
    const res1 = await fetch(`${API_URL}/register`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test User', email: 'testauth@example.com', password: 'password123' })
    });
    console.log('1. Successful registration:', await res1.json());

    // 2. Duplicate email
    const res2 = await fetch(`${API_URL}/register`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test User 2', email: 'testauth@example.com', password: 'password123' })
    });
    console.log('2. Duplicate email:', await res2.json());

    // 3. Invalid email
    const res3 = await fetch(`${API_URL}/register`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test User', email: 'not-an-email', password: 'password123' })
    });
    console.log('3. Invalid email:', await res3.json());

    // 4. Successful login
    const res4 = await fetch(`${API_URL}/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'testauth@example.com', password: 'password123' })
    });
    const loginData = await res4.json() as any;
    token = loginData.token;
    console.log('4. Successful login:', { user: loginData.user, token: token ? 'extracted' : 'null' });

    // 5. Wrong password
    const res5 = await fetch(`${API_URL}/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'testauth@example.com', password: 'wrongpassword' })
    });
    console.log('5. Wrong password:', await res5.json());

    // 6. Missing token
    const res6 = await fetch(`${API_URL}/me`, { method: 'GET' });
    console.log('6. Missing token:', await res6.json());

    // 7. Invalid token
    const res7 = await fetch(`${API_URL}/me`, {
        method: 'GET', headers: { 'Authorization': 'Bearer fake1234' }
    });
    console.log('7. Invalid token:', await res7.json());

    // 8. GET /me with valid token
    const res8 = await fetch(`${API_URL}/me`, {
        method: 'GET', headers: { 'Authorization': `Bearer ${token}` }
    });
    console.log('8. Valid token GET /me:', await res8.json());
}

testAuth();
