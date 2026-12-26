/**
 * Quick Test Script for FastFood Worker System
 * Run: node test-worker-endpoints.js
 */

const axios = require('axios');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const question = (query) => new Promise((resolve) => rl.question(query, resolve));

const BASE_URL = 'http://localhost:5000/api';
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function testEndpoint(name, method, url, data = null, headers = {}) {
  try {
    log(`\n📡 Testing: ${name}`, 'blue');
    console.log(`   ${method} ${url}`);
    
    const config = { headers };
    let response;
    
    if (method === 'GET') {
      response = await axios.get(url, config);
    } else if (method === 'POST') {
      response = await axios.post(url, data, config);
    } else if (method === 'PUT') {
      response = await axios.put(url, data, config);
    } else if (method === 'DELETE') {
      response = await axios.delete(url, config);
    }
    
    log('✅ Success!', 'green');
    console.log('   Response:', JSON.stringify(response.data, null, 2));
    return { success: true, data: response.data };
  } catch (error) {
    log('❌ Failed!', 'red');
    console.log('   Error:', error.response?.data || error.message);
    return { success: false, error: error.response?.data || error.message };
  }
}

async function runTests() {
  log('╔═══════════════════════════════════════════════════╗', 'blue');
  log('║   FastFood Worker System - API Test Suite        ║', 'blue');
  log('╚═══════════════════════════════════════════════════╝', 'blue');

  // Get inputs
  log('\n📝 Please provide the following information:', 'yellow');
  const sellerToken = await question('Seller Token (Bearer token): ');
  const fastFoodId = await question('FastFood ID to test with: ');
  const workerPhone = await question('Worker Phone (e.g., +254712345678): ');
  
  const tests = [];
  
  // Test 1: Create Worker
  log('\n═══ Test 1: Create Worker ═══', 'yellow');
  const createResult = await testEndpoint(
    'Create Worker',
    'POST',
    `${BASE_URL}/fast-food/workers`,
    {
      fastFoodId: parseInt(fastFoodId),
      name: 'Test Worker',
      phone: workerPhone,
      email: 'testworker@example.com',
      notificationChannels: {
        whatsapp: true,
        sms: true,
        email: false,
        inApp: true
      },
      permissions: {
        viewOrders: true,
        acceptOrders: true,
        markPacked: true,
        toggleAvailability: true
      }
    },
    { Authorization: `Bearer ${sellerToken}` }
  );
  tests.push({ name: 'Create Worker', ...createResult });

  // Test 2: Get All Workers
  log('\n═══ Test 2: Get All Workers ═══', 'yellow');
  const workersResult = await testEndpoint(
    'Get All Workers',
    'GET',
    `${BASE_URL}/fast-food/workers`,
    null,
    { Authorization: `Bearer ${sellerToken}` }
  );
  tests.push({ name: 'Get All Workers', ...workersResult });

  // Test 3: Get Workers for Specific FastFood
  log('\n═══ Test 3: Get Workers for FastFood ═══', 'yellow');
  const fastFoodWorkersResult = await testEndpoint(
    'Get FastFood Workers',
    'GET',
    `${BASE_URL}/fast-food/${fastFoodId}/workers`,
    null,
    { Authorization: `Bearer ${sellerToken}` }
  );
  tests.push({ name: 'Get FastFood Workers', ...fastFoodWorkersResult });

  // Test 4: Worker Login
  log('\n═══ Test 4: Worker Login ═══', 'yellow');
  const lastSixDigits = workerPhone.slice(-6);
  log(`   Using password: ${lastSixDigits}`, 'yellow');
  
  const loginResult = await testEndpoint(
    'Worker Login',
    'POST',
    `${BASE_URL}/auth/login`,
    {
      phone: workerPhone,
      password: lastSixDigits
    }
  );
  tests.push({ name: 'Worker Login', ...loginResult });

  let workerToken = null;
  if (loginResult.success && loginResult.data.token) {
    workerToken = loginResult.data.token;
    log(`   Worker Token: ${workerToken.substring(0, 20)}...`, 'green');
  }

  // Test 5: Worker Dashboard (if login succeeded)
  if (workerToken) {
    log('\n═══ Test 5: Worker Dashboard ═══', 'yellow');
    const dashboardResult = await testEndpoint(
      'Worker Dashboard',
      'GET',
      `${BASE_URL}/fast-food/worker/dashboard`,
      null,
      { Authorization: `Bearer ${workerToken}` }
    );
    tests.push({ name: 'Worker Dashboard', ...dashboardResult });

    // Test 6: Worker Orders
    log('\n═══ Test 6: Worker Orders ═══', 'yellow');
    const ordersResult = await testEndpoint(
      'Worker Orders',
      'GET',
      `${BASE_URL}/fast-food/worker/orders?status=pending`,
      null,
      { Authorization: `Bearer ${workerToken}` }
    );
    tests.push({ name: 'Worker Orders', ...ordersResult });
  } else {
    log('\n⚠️  Skipping worker-specific tests (login failed)', 'yellow');
  }

  // Test 7: Check FastFood has delivery fee fields
  log('\n═══ Test 7: FastFood Delivery Fee Fields ═══', 'yellow');
  const fastFoodResult = await testEndpoint(
    'Get FastFood Details',
    'GET',
    `${BASE_URL}/fast-food/${fastFoodId}`
  );
  tests.push({ name: 'FastFood Delivery Fee Fields', ...fastFoodResult });

  // Summary
  log('\n╔═══════════════════════════════════════════════════╗', 'blue');
  log('║              TEST SUMMARY                         ║', 'blue');
  log('╚═══════════════════════════════════════════════════╝', 'blue');

  const passed = tests.filter(t => t.success).length;
  const failed = tests.filter(t => !t.success).length;

  console.log('\n');
  tests.forEach(test => {
    const status = test.success ? '✅' : '❌';
    const color = test.success ? 'green' : 'red';
    log(`${status} ${test.name}`, color);
  });

  console.log('\n');
  log(`Total: ${tests.length} tests`, 'blue');
  log(`Passed: ${passed}`, 'green');
  log(`Failed: ${failed}`, failed > 0 ? 'red' : 'green');

  if (passed === tests.length) {
    log('\n🎉 All tests passed! Worker system is working correctly.', 'green');
  } else {
    log('\n⚠️  Some tests failed. Check the errors above.', 'yellow');
  }

  // Database Check Instructions
  log('\n╔═══════════════════════════════════════════════════╗', 'blue');
  log('║          DATABASE VERIFICATION                    ║', 'blue');
  log('╚═══════════════════════════════════════════════════╝', 'blue');
  
  console.log('\nTo verify database tables, run:');
  log('  cd backend', 'yellow');
  log('  sqlite3 database.sqlite', 'yellow');
  log('  .tables', 'yellow');
  log('  SELECT * FROM FastFoodWorkers;', 'yellow');
  log('  .quit', 'yellow');

  rl.close();
}

// Run the tests
runTests().catch(error => {
  log('\n❌ Test suite failed:', 'red');
  console.error(error);
  rl.close();
  process.exit(1);
});
