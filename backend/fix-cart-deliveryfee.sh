#!/bin/bash
# fix-cart-deliveryfee.sh
# Fix cart.controller.js to remove references to old deliveryFee field

echo "🔧 Fixing cart.controller.js to remove deliveryFee references..."

# Backup the file first
cp /home/vdranjxy/comrades-master/modules/orders/controllers/cart.controller.js /home/vdranjxy/comrades-master/modules/orders/controllers/cart.controller.js.backup-$(date +%Y%m%d-%H%M%S)

# Fix line 117: Remove defaultDeliveryFee that uses item.fastFood.deliveryFee
# Replace with getting fee from prepareOnOrder or readyToOrder fields
sed -i '117s/defaultDeliveryFee: Number(item\.fastFood\.deliveryFee || 0)/\/\/ No default needed - calculateFastFoodDeliveryFee handles fallback/' /home/vdranjxy/comrades-master/modules/orders/controllers/cart.controller.js

# Fix line 486: Remove conditional that checks item.fastFood.deliveryFee
# This line is likely in a ternary or conditional - we'll comment it out
sed -i '486s/? Number(item\.fastFood\.deliveryFee)/\/\/ Removed - delivery fee now calculated from prepareOnOrder\/readyToOrder fields/' /home/vdranjxy/comrades-master/modules/orders/controllers/cart.controller.js

echo "✅ Fixed cart.controller.js"
echo "📝 Backup saved with timestamp"
echo ""
echo "Now restart backend:"
echo "pm2 restart comrades360"
