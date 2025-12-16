import { makeContractDeploy, broadcastTransaction, AnchorMode } from '@stacks/transactions';
import { StacksTestnet, StacksMainnet } from '@stacks/network';
import { readFileSync } from 'fs';
import { config } from 'dotenv';

// Load environment variables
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
    fee: 50000n, // 0.05 STX (increased for reliability)
  };

  try {
    const transaction = await makeContractDeploy(txOptions);
    const broadcastResponse = await broadcastTransaction(transaction, network);

    if (broadcastResponse.error) {
      console.error(`❌ Error deploying ${contractName}:`, broadcastResponse.error);
      console.error('Reason:', broadcastResponse.reason);
      return { success: false, txid: null };
    }

    console.log(`✅ ${contractName} deployed!`);
    console.log(`   TX ID: ${broadcastResponse.txid}`);
    console.log(`   Explorer: https://explorer.hiro.so/txid/${broadcastResponse.txid}?chain=testnet`);
    console.log(`   Contract: ${process.env.DEPLOYER_ADDRESS}.${contractName}`);

    return { success: true, txid: broadcastResponse.txid };
  } catch (error) {
    console.error(`❌ Failed to deploy ${contractName}:`, error.message);
    return { success: false, txid: null };
  }
}

async function deployAll() {
  const networkType = process.env.NETWORK || 'testnet';
  const mnemonic = process.env.MNEMONIC;
  const deployerAddress = process.env.DEPLOYER_ADDRESS;

  console.log(`\n🚀 BITF Token Ecosystem Deployment`);
  console.log(`   Network: ${networkType.toUpperCase()}`);
  console.log(`   Deployer: ${deployerAddress}\n`);

  if (!mnemonic) {
    console.error(`❌ Missing MNEMONIC in .env file!`);
    process.exit(1);
  }

  if (!deployerAddress) {
    console.error(`❌ Missing DEPLOYER_ADDRESS in .env file!`);
    process.exit(1);
  }

  const network = networkType === 'mainnet'
    ? new StacksMainnet()
    : new StacksTestnet();

  // Derive private key from mnemonic
  console.log('🔑 Deriving private key from mnemonic...\n');

  const { generateWallet } = await import('@stacks/wallet-sdk');

  let privateKey;

  try {
    const wallet = await generateWallet({
      secretKey: mnemonic,
      password: '',
    });

    const account = wallet.accounts[0];
    privateKey = account.stxPrivateKey;

    console.log(`✅ Private key derived successfully`);
    console.log(`   Address: ${account.address}\n`);

    if (account.address !== deployerAddress) {
      console.warn(`⚠️  Warning: Derived address (${account.address}) doesn't match DEPLOYER_ADDRESS in .env`);
      console.log(`   Using derived address for deployment...\n`);
    }
  } catch (error) {
    console.error(`❌ Failed to derive private key from mnemonic:`, error.message);
    process.exit(1);
  }

  console.log('⏳ Starting deployment sequence...\n');
  console.log('═'.repeat(60));

  const deploymentResults = [];
  let successCount = 0;

  for (const contract of CONTRACTS) {
    const result = await deployContract(
      contract.name,
      contract.path,
      network,
      privateKey
    );

    deploymentResults.push({
      name: contract.name,
      ...result
    });

    if (result.success) {
      successCount++;
    }

    // Wait 30 seconds between deployments for nonce to increment
    if (successCount < CONTRACTS.length && result.success) {
      console.log('\n⏸️  Waiting 30 seconds before next deployment...');
      await new Promise(resolve => setTimeout(resolve, 30000));
    }
  }

  console.log('\n' + '═'.repeat(60));
  console.log(`\n🎉 Deployment Complete!`);
  console.log(`   Deployed: ${successCount}/${CONTRACTS.length} contracts\n`);

  // Print summary
  console.log('📋 Deployment Summary:\n');
  deploymentResults.forEach(result => {
    const status = result.success ? '✅' : '❌';
    console.log(`${status} ${result.name}`);
    if (result.txid) {
      console.log(`   Contract: ${deployerAddress}.${result.name}`);
      console.log(`   TX: ${result.txid}`);
    }
  });

  if (successCount === CONTRACTS.length) {
    console.log('\n✨ All contracts deployed successfully!');
    console.log('\n📋 Next Steps:');
    console.log('   1. Verify contracts on explorer');
    console.log('   2. Update frontend/.env.local with contract addresses:');
    console.log(`      NEXT_PUBLIC_BITF_TOKEN_CONTRACT=${deployerAddress}.bitf-token`);
    console.log(`      NEXT_PUBLIC_BITF_STAKING_CONTRACT=${deployerAddress}.bitf-staking`);
    console.log(`      NEXT_PUBLIC_BITF_VAULT_CONTRACT=${deployerAddress}.bitf-vault`);
    console.log(`      NEXT_PUBLIC_BITF_TIPPER_CONTRACT=${deployerAddress}.bitf-tipper`);
    console.log('   3. Fund staking reward pool');
    console.log('   4. Test in frontend: npm run dev\n');
  } else {
    console.log('\n⚠️  Some contracts failed to deploy. Check errors above.\n');
  }
}

deployAll().catch(console.error);
