/**
 * BITF Token - ALEX DEX Listing Script
 *
 * This script provides a template for listing BITF on ALEX DEX
 * Requires manual configuration and verification
 */

import { makeContractCall, broadcastTransaction, AnchorMode } from '@stacks/transactions';
import { StacksTestnet, StacksMainnet } from '@stacks/network';

const ALEX_DEX_CONFIG = {
  testnet: {
    poolContract: 'ST1HTBVD3JG9C05J7HBJTHGR0GGW7KXW28M5JS8QE.amm-pool-v2-01',
    registryContract: 'ST1HTBVD3JG9C05J7HBJTHGR0GGW7KXW28M5JS8QE.token-registry',
  },
  mainnet: {
    poolContract: 'SP3K8BC0PPEVCV7NZ6QSRWPQ2JE9E5B6N3PA0KBR9.amm-pool-v2-01',
    registryContract: 'SP3K8BC0PPEVCV7NZ6QSRWPQ2JE9E5B6N3PA0KBR9.token-registry',
  },
};

async function listOnAlex(networkType = 'testnet') {
  console.log('\n🚀 BITF Token - ALEX DEX Listing\n');
  console.log('═'.repeat(60));

  console.log(`\n📋 Pre-listing Checklist:\n`);
  console.log('  ☐ BITF token deployed and verified');
  console.log('  ☐ Token metadata set (name, symbol, decimals)');
  console.log('  ☐ Sufficient liquidity available (recommended: 10,000+ BITF)');
  console.log('  ☐ STX for initial liquidity pool (recommended: 1,000+ STX)');
  console.log('  ☐ ALEX DEX account created and verified');
  console.log('  ☐ Token logo uploaded to IPFS or CDN');
  console.log('  ☐ Social media accounts set up\n');

  console.log('═'.repeat(60));
  console.log('\n📝 Next Steps:\n');

  console.log('1. Visit ALEX DEX: https://app.alexlab.co');
  console.log('2. Connect your Stacks wallet');
  console.log('3. Navigate to "Pools" → "Create Pool"');
  console.log('4. Configure BITF/STX trading pair:');
  console.log('   - Token A: BITF (your deployed contract)');
  console.log('   - Token B: STX');
  console.log('   - Initial Price: Set competitive rate');
  console.log('   - Liquidity: Add initial BITF + STX');
  console.log('5. Submit token listing request to ALEX team');
  console.log('6. Share listing on social media\n');

  console.log('═'.repeat(60));
  console.log('\n💡 Recommended Initial Liquidity:\n');

  console.log('  Option 1 (Conservative):');
  console.log('    - 5,000 BITF + 500 STX');
  console.log('    - Initial Price: ~$0.05 per BITF\n');

  console.log('  Option 2 (Moderate):');
  console.log('    - 10,000 BITF + 1,000 STX');
  console.log('    - Initial Price: ~$0.05 per BITF\n');

  console.log('  Option 3 (Aggressive):');
  console.log('    - 25,000 BITF + 2,500 STX');
  console.log('    - Initial Price: ~$0.05 per BITF\n');

  console.log('═'.repeat(60));
  console.log('\n⚠️  Important Considerations:\n');

  console.log('  • Impermanent loss: Be aware of IL risk in AMM pools');
  console.log('  • Price volatility: Initial trading may be volatile');
  console.log('  • Liquidity depth: More liquidity = better price stability');
  console.log('  • Trading fees: Default 0.3% fee on swaps');
  console.log('  • Marketing: Announce listing to drive initial volume\n');

  console.log('═'.repeat(60));
  console.log('\n📊 Post-Listing Monitoring:\n');

  console.log('  • Track trading volume on ALEX dashboard');
  console.log('  • Monitor price movements and liquidity depth');
  console.log('  • Engage with community about trading');
  console.log('  • Consider liquidity mining incentives');
  console.log('  • Add additional pools (BITF/USDA, BITF/ALEX, etc.)\n');

  console.log('═'.repeat(60));
  console.log('\n🔗 Useful Links:\n');

  console.log('  ALEX DEX: https://app.alexlab.co');
  console.log('  ALEX Docs: https://docs.alexlab.co');
  console.log('  ALEX Discord: https://discord.gg/alexlab');
  console.log('  Listing Guide: https://docs.alexlab.co/protocol/list-token\n');

  console.log('═'.repeat(60));
  console.log('\n✅ Ready to list BITF on ALEX DEX!\n');
}

// Run the listing guide
listOnAlex(process.argv[2] || 'testnet').catch(console.error);
