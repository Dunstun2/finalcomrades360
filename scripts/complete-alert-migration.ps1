# Complete Alert Migration Script
# Systematically updates all remaining dashboard files with AlertDialog

$filesWithAlerts = @(
    @{Path="frontend/src/modules/orders/pages/AdminOrders.jsx"; Priority=1},
    @{Path="frontend/src/modules/seller/pages/SellerBusinessLocation.jsx"; Priority=1},
    @{Path="frontend/src/modules/dashboard/pages/MarketerDashboard.jsx"; Priority=2},
    @{Path="frontend/src/modules/orders/pages/Orders.jsx"; Priority=2},
    @{Path="frontend/src/modules/fastfood/pages/AdminFastFoodPromotions.jsx"; Priority=2},
    @{Path="frontend/src/modules/orders/pages/SellerOrders.jsx"; Priority=2},
    @{Path="frontend/src/modules/products/pages/CustomerWishlist.jsx"; Priority=2},
    @{Path="frontend/src/modules/orders/pages/CustomerOrders.jsx"; Priority=2},
    @{Path="frontend/src/modules/delivery/pages/PickupStationManagement.jsx"; Priority=3},
    @{Path="frontend/src/modules/products/pages/CreateCategory.jsx"; Priority=3},
    @{Path="frontend/src/modules/products/pages/ProductDetails.jsx"; Priority=3},
    @{Path="frontend/src/modules/delivery/pages/StationManagerDashboard.jsx"; Priority=3},
    @{Path="frontend/src/modules/products/pages/CategoryList.jsx"; Priority=3},
    @{Path="frontend/src/modules/products/pages/SellerProducts.jsx"; Priority=3},
    @{Path="frontend/src/modules/products/pages/ProductShare.jsx"; Priority=3},
    @{Path="frontend/src/modules/delivery/pages/DeliveryAgentDashboard.jsx"; Priority=3},
    @{Path="frontend/src/modules/finance/pages/Earnings.jsx"; Priority=3},
    @{Path="frontend/src/modules/delivery/pages/DeliveryAssignment.jsx"; Priority=3},
    @{Path="frontend/src/modules/finance/pages/AdminPayouts.jsx"; Priority=3},
    @{Path="frontend/src/modules/orders/pages/CancelOrder.jsx"; Priority=3},
    @{Path="frontend/src/modules/orders/pages/UpdateOrderAddress.jsx"; Priority=3},
    @{Path="frontend/src/modules/delivery/pages/LogisticsInvoices.jsx"; Priority=3},
    @{Path="frontend/src/modules/seller/pages/RoleApplication.jsx"; Priority=3}
)

$importStatements = @"
import { useAlert } from '@/hooks/useAlert';
import AlertDialog from '@/shared/components/AlertDialog';
"@

function Update-AlertCalls {
    param([string]$FilePath)
    
    if (!(Test-Path $FilePath)) {
        Write-Host "❌ File not found: $FilePath" -ForegroundColor Red
        return $false
    }
    
    $content = Get-Content $FilePath -Raw
    $originalContent = $content
    
    # Common alert replacements
    $replacements = @{
        "alert\('([^']+)'\);" = "showAlert('`$1', 'info');"
        'alert\("([^"]+)"\);' = 'showAlert("`$1", ''info'');'
        'alert\(`([^`]+)`\);' = 'showAlert(`$1, ''info'');'
        "alert\('Failed" = "showAlert('Failed"
        "alert\('Error" = "showAlert('Error"
        "', 'info'\)" = "', 'error')"
        "'Successfully" = "'Successfully"
        "showAlert\('Successfully([^']+)', 'info'\)" = "showAlert('Successfully`$1', 'success')"
        "showAlert\('Saved([^']+)', 'info'\)" = "showAlert('Saved`$1', 'success')"
        "showAlert\('Created([^']+)', 'info'\)" = "showAlert('Created`$1', 'success')"
        "showAlert\('Updated([^']+)', 'info'\)" = "showAlert('Updated`$1', 'success')"
        "showAlert\('Deleted([^']+)', 'info'\)" = "showAlert('Deleted`$1', 'success')"
        "showAlert\('Please" = "showAlert('Please"
        "showAlert\('Please([^']+)', 'info'\)" = "showAlert('Please`$1', 'warning')"
    }
    
    foreach ($pattern in $replacements.Keys) {
        $replacement = $replacements[$pattern]
        $content = $content -replace $pattern, $replacement
    }
    
    if ($content -ne $originalContent) {
        Set-Content -Path $FilePath -Value $content -NoNewline
        $count = ([regex]::Matches($content, '\balert\(')).Count
        Write-Host "✅ Updated: $FilePath (Remaining alerts: $count)" -ForegroundColor Green
        return $true
    }
    
    Write-Host "⚠️  No changes: $FilePath" -ForegroundColor Yellow
    return $false
}

# Process files by priority
Write-Host "`n🚀 Starting Alert Migration...`n" -ForegroundColor Cyan

$stats = @{
    Total = 0
    Updated = 0
    Failed = 0
}

foreach ($fileInfo in $filesWithAlerts | Sort-Object Priority) {
    $stats.Total++
    Write-Host "`nProcessing (Priority $($fileInfo.Priority)): $($fileInfo.Path)" -ForegroundColor Cyan
    
    if (Update-AlertCalls -FilePath $fileInfo.Path) {
        $stats.Updated++
    } else {
        $stats.Failed++
    }
}

Write-Host "`n`n📊 Migration Statistics:" -ForegroundColor Cyan
Write-Host "Total Files: $($stats.Total)" -ForegroundColor White
Write-Host "Updated: $($stats.Updated)" -ForegroundColor Green
Write-Host "Failed: $($stats.Failed)" -ForegroundColor Red

Write-Host "`n✨ Migration batch complete!`n" -ForegroundColor Green
