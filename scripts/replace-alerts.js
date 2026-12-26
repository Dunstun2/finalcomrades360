#!/usr/bin/env node

/**
 * Script to automatically replace alert() calls with AlertDialog
 * Usage: node scripts/replace-alerts.js <filepath>
 */

const fs = require('fs');
const path = require('path');

function replaceAlertsInFile(filePath) {
    console.log(`Processing: ${filePath}`);
    
    let content = fs.readFileSync(filePath, 'utf8');
    let modified = false;
    
    // Check if file already has AlertDialog imports
    const hasAlertDialog = content.includes('AlertDialog') && content.includes('useAlert');
    
    if (!hasAlertDialog) {
        // Add imports after the last import statement
        const lastImportIndex = content.lastIndexOf('\nimport ');
        if (lastImportIndex !== -1) {
            const nextLineAfterImport = content.indexOf('\n', lastImportIndex + 1);
            const importToAdd = `\nimport AlertDialog from '@/shared/components/AlertDialog';\nimport useAlert from '@/hooks/useAlert';`;
            content = content.slice(0, nextLineAfterImport) + importToAdd + content.slice(nextLineAfterImport);
            modified = true;
            console.log('  ✓ Added imports');
        }
    }
    
    // Find the component function and add useAlert hook
    const functionMatch = content.match(/export default function \w+\(\) \{/);
    if (functionMatch && !content.includes('useAlert()')) {
        const insertPoint = functionMatch.index + functionMatch[0].length;
        const hookDeclaration = `\n    const { alertState, showAlert, closeAlert } = useAlert();`;
        content = content.slice(0, insertPoint) + hookDeclaration + content.slice(insertPoint);
        modified = true;
        console.log('  ✓ Added useAlert hook');
    }
    
    // Replace alert() calls
    const alertPattern = /alert\(['"`](.*?)['"`]\)/g;
    const matches = content.match(alertPattern);
    
    if (matches) {
        console.log(`  Found ${matches.length} alert() calls`);
        
        // Replace each alert() with showAlert()
        content = content.replace(
            /alert\(['"`](.*?)['"`]\)/g,
            (match, message) => {
                let type = 'info';
                if (message.toLowerCase().includes('success') || message.includes('✅')) {
                    type = 'success';
                } else if (message.toLowerCase().includes('error') || message.toLowerCase().includes('failed')) {
                    type = 'error';
                } else if (message.toLowerCase().includes('please') || message.toLowerCase().includes('must')) {
                    type = 'warning';
                }
                return `showAlert('${message}', '${type}')`;
            }
        );
        
        // Replace template literal alerts
        content = content.replace(
            /alert\(`(.*?)`\)/g,
            (match, message) => {
                return `showAlert(\`${message}\`, 'info')`;
            }
        );
        
        // Replace concatenated alerts
        content = content.replace(
            /alert\((.*?)\)/g,
            (match, expression) => {
                if (expression.includes('+') || expression.includes('||')) {
                    return `showAlert(${expression}, 'error')`;
                }
                return match; // Keep original if pattern doesn't match
            }
        );
        
        modified = true;
        console.log('  ✓ Replaced alert() calls');
    }
    
    // Add AlertDialog component before the last closing tags
    if (!content.includes('<AlertDialog')) {
        // Find the last return statement's closing div
        const returnMatch = content.match(/return \(([\s\S]*?)^  \);/m);
        if (returnMatch) {
            const alertDialogComponent = `\n            <AlertDialog
                isOpen={alertState.isOpen}
                onClose={closeAlert}
                title={alertState.title}
                message={alertState.message}
                type={alertState.type}
            />\n`;
            
            // Insert before the last closing tag
            const lastClosingDiv = content.lastIndexOf('</div>\n    </');
            if (lastClosingDiv !== -1) {
                content = content.slice(0, lastClosingDiv + 6) + '\n' + alertDialogComponent + content.slice(lastClosingDiv + 6);
                modified = true;
                console.log('  ✓ Added AlertDialog component');
            }
        }
    }
    
    if (modified) {
        fs.writeFileSync(filePath, content, 'utf8');
        console.log(`✅ Updated: ${filePath}\n`);
        return true;
    } else {
        console.log(`⚠️  No changes needed: ${filePath}\n`);
        return false;
    }
}

// Main execution
const args = process.argv.slice(2);

if (args.length === 0) {
    console.log('Usage: node scripts/replace-alerts.js <filepath>');
    console.log('Example: node scripts/replace-alerts.js frontend/src/modules/users/pages/CustomerOverview.jsx');
    process.exit(1);
}

const filePath = args[0];

if (!fs.existsSync(filePath)) {
    console.error(`Error: File not found: ${filePath}`);
    process.exit(1);
}

try {
    replaceAlertsInFile(filePath);
} catch (error) {
    console.error(`Error processing file: ${error.message}`);
    process.exit(1);
}
