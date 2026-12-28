/**
 * Quick script to check which seller has the most items
 */

const { User, Product, FastFood, Service } = require('../database/models.registry');

async function checkSellerItems() {
  try {
    console.log('\n🔍 Checking seller inventory...\n');

    // Get all sellers
    const sellers = await User.findAll({
      where: {
        role: 'seller'
      },
      attributes: ['id', 'name', 'businessName', 'businessNames', 'sellsProducts', 'sellsFastFood', 'offersServices']
    });

    const results = [];

    for (const seller of sellers) {
      // Count items (note: FastFood uses 'vendor' field, Service uses 'userId' field)
      const productCount = await Product.count({ where: { sellerId: seller.id } });
      const fastfoodCount = await FastFood.count({ where: { vendor: seller.id } });
      const serviceCount = await Service.count({ where: { userId: seller.id } });

      const totalItems = productCount + fastfoodCount + serviceCount;

      results.push({
        id: seller.id,
        name: seller.name,
        businessName: seller.businessName,
        products: productCount,
        fastfood: fastfoodCount,
        services: serviceCount,
        total: totalItems,
        flags: {
          sellsProducts: seller.sellsProducts,
          sellsFastFood: seller.sellsFastFood,
          offersServices: seller.offersServices
        }
      });
    }

    // Sort by total items
    results.sort((a, b) => b.total - a.total);

    // Display results
    console.log('┌─────┬──────────────────────────┬──────────┬──────────┬──────────┬───────┐');
    console.log('│ ID  │ Seller Name              │ Products │ FastFood │ Services │ Total │');
    console.log('├─────┼──────────────────────────┼──────────┼──────────┼──────────┼───────┤');

    results.forEach(r => {
      const name = (r.name || '').padEnd(24).substring(0, 24);
      const id = String(r.id).padEnd(3);
      const products = String(r.products).padStart(8);
      const fastfood = String(r.fastfood).padStart(8);
      const services = String(r.services).padStart(8);
      const total = String(r.total).padStart(5);

      console.log(`│ ${id} │ ${name} │ ${products} │ ${fastfood} │ ${services} │ ${total} │`);
    });

    console.log('└─────┴──────────────────────────┴──────────┴──────────┴──────────┴───────┘');

    if (results.length > 0 && results[0].total > 0) {
      console.log(`\n🏆 Winner: ${results[0].name} with ${results[0].total} total items!`);
      console.log(`   • Products: ${results[0].products}`);
      console.log(`   • FastFood: ${results[0].fastfood}`);
      console.log(`   • Services: ${results[0].services}`);
    } else {
      console.log('\n⚠️  No sellers with items found.');
    }

    console.log('\n✅ Done!\n');
    process.exit(0);

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

checkSellerItems();
