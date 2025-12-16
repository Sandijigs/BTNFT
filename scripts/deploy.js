import { makeContractDeploy, broadcastTransaction, AnchorMode } from '@stacks/transactions';
import { StacksTestnet, StacksMainnet } from '@stacks/network';
import { readFileSync } from 'fs';
import { config } from 'dotenv';

config();

const CONTRACTS = [
  {
    name: 'bitf-token',
    path: './contracts/bitf-token.clar',
  },
  {
    name: 'bitf-staking',
    path: './contracts/bitf-staking.clar',
  },
  {
    name: 'bitf-vault',
    path: './contracts/bitf-vault.clar',
  },
  {
    name: 'bitf-tipper',
    path: './contracts/bitf-tipper.clar',
  },
];

async function deployContract(contractName, contractPath, network, senderKey) {
  console.log(`\n📝 Deploying ${contractName}...`);

  const codeBody = readFileSync(contractPath, 'utf-8');

  const txOptions = {
    contractName,
    codeBody,
    senderKey,
    network,
    anchorMode: AnchorMode.Any,
    fee: 10000n, // 0.01 STX
  };

  try {
    const transaction = await makeContractDeploy(txOptions);
    const broadcastResponse = await broadcastTransaction(transaction, network);

    if (broadcastResponse.error) {
      console.error(`❌ Error deploying ${contractName}:`, broadcastResponse.error);
      console.error('Reason:', broadcastResponse.reason);
      return false;
    }

    console.log(`✅ ${contractName} deployed!`);
    console.log(`   TX ID: ${broadcastResponse.txid}`);
    console.log(`   Explorer: ${network.coreApiUrl.replace('/v2', '')}/txid/${broadcastResponse.txid}`);

    return true;
  } catch (error) {
    console.error(`❌ Failed to deploy ${contractName}:`, error.message);
    return false;
  }
}

async function deployAll() {
  const networkType = process.argv[2] || 'testnet';

  console.log(`\n🚀 BITF Token Ecosystem Deployment`);
  console.log(`   Network: ${networkType.toUpperCase()}\n`);

  const network = networkType === 'mainnet'
    ? new StacksMainnet()
    : new StacksTestnet();

  const senderKey = process.env[`${networkType.toUpperCase()}_PRIVATE_KEY`];

  if (!senderKey) {
    console.error(`❌ Missing private key! Set ${networkType.toUpperCase()}_PRIVATE_KEY in .env`);
    process.exit(1);
  }

  console.log('⏳ Starting deployment sequence...\n');
  console.log('═'.repeat(60));

  let successCount = 0;

  for (const contract of CONTRACTS) {
    const success = await deployContract(
      contract.name,
      contract.path,
      network,
      senderKey
    );

    if (success) {
      successCount++;
    }

    // Wait 30 seconds between deployments to ensure nonce increments
    if (successCount < CONTRACTS.length) {
      console.log('\n⏸️  Waiting 30 seconds before next deployment...');
      await new Promise(resolve => setTimeout(resolve, 30000));
    }
  }

  console.log('\n' + '═'.repeat(60));
  console.log(`\n🎉 Deployment Complete!`);
  console.log(`   Deployed: ${successCount}/${CONTRACTS.length} contracts`);

  if (successCount === CONTRACTS.length) {
    console.log('\n✨ All contracts deployed successfully!');
    console.log('\n📋 Next Steps:');
    console.log('   1. Verify contracts on explorer');
    console.log('   2. Update frontend contract addresses');
    console.log('   3. Fund staking reward pool');
    console.log('   4. Update token metadata URI');
  } else {
    console.log('\n⚠️  Some contracts failed to deploy. Check errors above.');
  }
}

deployAll().catch(console.error);
