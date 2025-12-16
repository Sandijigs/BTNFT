#!/bin/bash

# BITF Token Ecosystem - Setup Verification Script
# Run this to verify your project is properly configured

echo "═══════════════════════════════════════════════════════════"
echo "🔍 BITF Token Ecosystem - Setup Verification"
echo "═══════════════════════════════════════════════════════════"
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

SUCCESS=0
WARNINGS=0
ERRORS=0

# Check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Print status
print_status() {
    if [ $1 -eq 0 ]; then
        echo -e "${GREEN}✅ $2${NC}"
        SUCCESS=$((SUCCESS + 1))
    else
        echo -e "${RED}❌ $2${NC}"
        ERRORS=$((ERRORS + 1))
    fi
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
    WARNINGS=$((WARNINGS + 1))
}

echo "📦 Checking Prerequisites..."
echo "─────────────────────────────────────────────────────────"

# Check Clarinet
if command_exists clarinet; then
    print_status 0 "Clarinet installed ($(clarinet --version 2>&1 | head -n1))"
else
    print_status 1 "Clarinet not found - Install: brew install clarinet"
fi

# Check Node.js
if command_exists node; then
    NODE_VERSION=$(node --version)
    print_status 0 "Node.js installed ($NODE_VERSION)"
else
    print_status 1 "Node.js not found - Install: https://nodejs.org"
fi

# Check npm
if command_exists npm; then
    NPM_VERSION=$(npm --version)
    print_status 0 "npm installed (v$NPM_VERSION)"
else
    print_status 1 "npm not found - Should come with Node.js"
fi

echo ""
echo "📁 Checking Project Structure..."
echo "─────────────────────────────────────────────────────────"

# Check contracts
for contract in bitf-token bitf-staking bitf-vault bitf-tipper; do
    if [ -f "contracts/$contract.clar" ]; then
        print_status 0 "Contract: $contract.clar"
    else
        print_status 1 "Contract missing: $contract.clar"
    fi
done

# Check tests
for test in bitf-token bitf-staking bitf-vault bitf-tipper; do
    if [ -f "tests/$test.test.ts" ]; then
        print_status 0 "Test: $test.test.ts"
    else
        print_status 1 "Test missing: $test.test.ts"
    fi
done

# Check configuration files
CONFIG_FILES=(
    "Clarinet.toml"
    "package.json"
    "vitest.config.js"
    "settings/Devnet.toml"
    "settings/Testnet.toml"
    "settings/Mainnet.toml"
)

for file in "${CONFIG_FILES[@]}"; do
    if [ -f "$file" ]; then
        print_status 0 "Config: $file"
    else
        print_status 1 "Config missing: $file"
    fi
done

echo ""
echo "🎨 Checking Frontend..."
echo "─────────────────────────────────────────────────────────"

FRONTEND_FILES=(
    "frontend/package.json"
    "frontend/next.config.js"
    "frontend/tailwind.config.js"
    "frontend/tsconfig.json"
    "frontend/app/page.tsx"
    "frontend/app/layout.tsx"
    "frontend/app/globals.css"
    "frontend/public/logo.svg"
    "frontend/public/metadata.json"
)

for file in "${FRONTEND_FILES[@]}"; do
    if [ -f "$file" ]; then
        print_status 0 "Frontend: ${file#frontend/}"
    else
        print_status 1 "Frontend missing: ${file#frontend/}"
    fi
done

echo ""
echo "📚 Checking Documentation..."
echo "─────────────────────────────────────────────────────────"

DOC_FILES=(
    "README.md"
    "DEPLOYMENT.md"
    "SETUP.md"
    "PROJECT_SUMMARY.md"
    "LICENSE"
)

for file in "${DOC_FILES[@]}"; do
    if [ -f "$file" ]; then
        print_status 0 "Doc: $file"
    else
        print_status 1 "Doc missing: $file"
    fi
done

echo ""
echo "🛠️  Checking Scripts..."
echo "─────────────────────────────────────────────────────────"

SCRIPT_FILES=(
    "scripts/deploy.js"
    "scripts/list-on-alex.js"
    "scripts/verify-setup.sh"
)

for file in "${SCRIPT_FILES[@]}"; do
    if [ -f "$file" ]; then
        print_status 0 "Script: ${file#scripts/}"
    else
        print_status 1 "Script missing: ${file#scripts/}"
    fi
done

echo ""
echo "🔐 Checking Environment..."
echo "─────────────────────────────────────────────────────────"

if [ -f ".env.example" ]; then
    print_status 0 "Environment template exists (.env.example)"
else
    print_status 1 "Environment template missing (.env.example)"
fi

if [ -f ".env" ]; then
    print_warning "Environment file exists (.env) - Ensure private keys are set"
else
    print_warning "No .env file - Copy from .env.example and configure"
fi

if [ -f ".gitignore" ]; then
    print_status 0 "Git ignore configured (.gitignore)"
else
    print_status 1 "Git ignore missing (.gitignore)"
fi

echo ""
echo "📦 Checking Dependencies..."
echo "─────────────────────────────────────────────────────────"

if [ -d "node_modules" ]; then
    print_status 0 "Root dependencies installed"
else
    print_warning "Root dependencies not installed - Run: npm install"
fi

if [ -d "frontend/node_modules" ]; then
    print_status 0 "Frontend dependencies installed"
else
    print_warning "Frontend dependencies not installed - Run: cd frontend && npm install"
fi

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "📊 Verification Summary"
echo "═══════════════════════════════════════════════════════════"
echo ""
echo -e "${GREEN}✅ Success: $SUCCESS${NC}"
echo -e "${YELLOW}⚠️  Warnings: $WARNINGS${NC}"
echo -e "${RED}❌ Errors: $ERRORS${NC}"
echo ""

if [ $ERRORS -eq 0 ] && [ $WARNINGS -eq 0 ]; then
    echo -e "${GREEN}🎉 Perfect! Your BITF Token Ecosystem is fully configured!${NC}"
    echo ""
    echo "Next steps:"
    echo "1. Run tests: npm test"
    echo "2. Deploy to testnet: npm run deploy:testnet"
    echo "3. Start frontend: npm run dev"
elif [ $ERRORS -eq 0 ]; then
    echo -e "${YELLOW}⚠️  Setup is mostly complete, but check warnings above${NC}"
    echo ""
    echo "Recommended actions:"
    if [ ! -f ".env" ]; then
        echo "• Create .env file: cp .env.example .env"
    fi
    if [ ! -d "node_modules" ]; then
        echo "• Install dependencies: npm install"
    fi
    if [ ! -d "frontend/node_modules" ]; then
        echo "• Install frontend: cd frontend && npm install"
    fi
else
    echo -e "${RED}❌ Setup is incomplete. Please fix errors above.${NC}"
    echo ""
    echo "Common fixes:"
    echo "• Install Clarinet: brew install clarinet"
    echo "• Install Node.js: https://nodejs.org"
    echo "• Check you're in the project root directory"
fi

echo ""
echo "═══════════════════════════════════════════════════════════"
