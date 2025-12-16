'use client';

import { useState, useEffect } from 'react';
import { AppConfig, UserSession, showConnect } from '@stacks/connect';
import { StacksTestnet, StacksMainnet } from '@stacks/network';
import {
  uintCV,
  principalCV,
  noneCV,
  PostConditionMode,
} from '@stacks/transactions';
import { openContractCall } from '@stacks/connect';

const appConfig = new AppConfig(['store_write', 'publish_data']);
const userSession = new UserSession({ appConfig });

const NETWORK = process.env.NEXT_PUBLIC_NETWORK === 'mainnet'
  ? new StacksMainnet()
  : new StacksTestnet();

const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_BITF_TOKEN_CONTRACT?.split('.')[0] || '';
const TOKEN_CONTRACT = 'bitf-token';
const STAKING_CONTRACT = 'bitf-staking';

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [userData, setUserData] = useState<any>(null);
  const [balance, setBalance] = useState<string>('0');
  const [transferAmount, setTransferAmount] = useState('');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [stakeAmount, setStakeAmount] = useState('');
  const [lockPeriod, setLockPeriod] = useState('1008'); // 7 days

  useEffect(() => {
    setMounted(true);
    if (userSession.isUserSignedIn()) {
      setUserData(userSession.loadUserData());
      fetchBalance();
    }
  }, []);

  const fetchBalance = async () => {
    if (!userSession.isUserSignedIn()) return;

    const userAddress = userSession.loadUserData().profile.stxAddress.testnet;

    try {
      const response = await fetch(
        `${NETWORK.coreApiUrl}/v2/contracts/call-read/${CONTRACT_ADDRESS}/${TOKEN_CONTRACT}/get-balance`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sender: userAddress,
            arguments: [`0x${Buffer.from(principalCV(userAddress).buffer).toString('hex')}`],
          }),
        }
      );

      const result = await response.json();
      if (result.okay) {
        const balanceValue = parseInt(result.result.substr(2), 16);
        setBalance((balanceValue / 100000000).toFixed(2));
      }
    } catch (error) {
      console.error('Error fetching balance:', error);
    }
  };

  const connectWallet = () => {
    showConnect({
      appDetails: {
        name: 'BITF Token',
        icon: window.location.origin + '/logo.svg',
      },
      redirectTo: '/',
      onFinish: () => {
        setUserData(userSession.loadUserData());
        fetchBalance();
      },
      userSession,
    });
  };

  const disconnect = () => {
    userSession.signUserOut('/');
    setUserData(null);
    setBalance('0');
  };

  const handleTransfer = async () => {
    if (!transferAmount || !recipientAddress) return;

    const amount = Math.floor(parseFloat(transferAmount) * 100000000);

    await openContractCall({
      network: NETWORK,
      contractAddress: CONTRACT_ADDRESS,
      contractName: TOKEN_CONTRACT,
      functionName: 'transfer',
      functionArgs: [
        uintCV(amount),
        principalCV(userSession.loadUserData().profile.stxAddress.testnet),
        principalCV(recipientAddress),
        noneCV(),
      ],
      postConditionMode: PostConditionMode.Deny,
      postConditions: [],
      onFinish: (data) => {
        console.log('Transfer successful:', data);
        setTransferAmount('');
        setRecipientAddress('');
        setTimeout(fetchBalance, 3000);
      },
    });
  };

  const handleStake = async () => {
    if (!stakeAmount) return;

    const amount = Math.floor(parseFloat(stakeAmount) * 100000000);

    await openContractCall({
      network: NETWORK,
      contractAddress: CONTRACT_ADDRESS,
      contractName: STAKING_CONTRACT,
      functionName: 'stake',
      functionArgs: [uintCV(amount), uintCV(parseInt(lockPeriod))],
      postConditionMode: PostConditionMode.Deny,
      postConditions: [],
      onFinish: (data) => {
        console.log('Stake successful:', data);
        setStakeAmount('');
        setTimeout(fetchBalance, 3000);
      },
    });
  };

  if (!mounted) return null;

  return (
    <main className="min-h-screen">
      {/* Header */}
      <header className="border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-bitcoin-500 rounded-full flex items-center justify-center text-2xl font-bold text-gray-900">
                ₿
              </div>
              <div>
                <h1 className="text-2xl font-bold">BITF Token</h1>
                <p className="text-sm text-gray-400">Bitcoin Internet Fungible</p>
              </div>
            </div>
            <div>
              {!userData ? (
                <button onClick={connectWallet} className="btn-primary">
                  Connect Wallet
                </button>
              ) : (
                <div className="flex items-center space-x-4">
                  <div className="text-right">
                    <p className="text-sm text-gray-400">Balance</p>
                    <p className="text-xl font-bold text-bitcoin-500">{balance} BITF</p>
                  </div>
                  <button onClick={disconnect} className="btn-secondary">
                    Disconnect
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {!userData ? (
          <div className="text-center py-20">
            <div className="inline-block w-20 h-20 bg-bitcoin-500 rounded-full flex items-center justify-center text-4xl font-bold text-gray-900 mb-6">
              ₿
            </div>
            <h2 className="text-4xl font-bold mb-4">Welcome to BITF Token</h2>
            <p className="text-xl text-gray-400 mb-8">
              Bitcoin-native DeFi ecosystem with staking, vaults, and tipping
            </p>
            <button onClick={connectWallet} className="btn-primary text-lg">
              Connect Wallet to Get Started
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-8">
            {/* Transfer Card */}
            <div className="card">
              <h2 className="text-2xl font-bold mb-6 flex items-center">
                <span className="text-bitcoin-500 mr-2">→</span>
                Transfer BITF
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Amount</label>
                  <input
                    type="number"
                    placeholder="0.00"
                    className="input-field"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Recipient Address</label>
                  <input
                    type="text"
                    placeholder="SP2J6ZY48GV1EZ5V2V5RB9MP66SW86PYKKNRV9EJ7"
                    className="input-field"
                    value={recipientAddress}
                    onChange={(e) => setRecipientAddress(e.target.value)}
                  />
                </div>
                <button
                  onClick={handleTransfer}
                  disabled={!transferAmount || !recipientAddress}
                  className="btn-primary w-full disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Send BITF
                </button>
              </div>
            </div>

            {/* Staking Card */}
            <div className="card">
              <h2 className="text-2xl font-bold mb-6 flex items-center">
                <span className="text-bitcoin-500 mr-2">⚡</span>
                Stake & Earn
              </h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Stake Amount</label>
                  <input
                    type="number"
                    placeholder="0.00"
                    className="input-field"
                    value={stakeAmount}
                    onChange={(e) => setStakeAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Lock Period</label>
                  <select
                    className="input-field"
                    value={lockPeriod}
                    onChange={(e) => setLockPeriod(e.target.value)}
                  >
                    <option value="1008">7 Days (10% APR)</option>
                    <option value="4320">30 Days (30% APR)</option>
                    <option value="12960">90 Days (60% APR)</option>
                  </select>
                </div>
                <button
                  onClick={handleStake}
                  disabled={!stakeAmount}
                  className="btn-primary w-full disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Stake BITF
                </button>
              </div>
            </div>

            {/* Features Grid */}
            <div className="card md:col-span-2">
              <h2 className="text-2xl font-bold mb-6">Ecosystem Features</h2>
              <div className="grid sm:grid-cols-3 gap-6">
                <div className="text-center p-4 bg-gray-700 rounded-lg">
                  <div className="text-4xl mb-2">🏦</div>
                  <h3 className="font-bold mb-1">Vaults</h3>
                  <p className="text-sm text-gray-400">Deposit STX/sBTC as collateral</p>
                </div>
                <div className="text-center p-4 bg-gray-700 rounded-lg">
                  <div className="text-4xl mb-2">💰</div>
                  <h3 className="font-bold mb-1">Tipping</h3>
                  <p className="text-sm text-gray-400">Send tips to any Stacks address</p>
                </div>
                <div className="text-center p-4 bg-gray-700 rounded-lg">
                  <div className="text-4xl mb-2">⚡</div>
                  <h3 className="font-bold mb-1">Atomic Swaps</h3>
                  <p className="text-sm text-gray-400">Trustless BTC↔BITF swaps</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="border-t border-gray-800 mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 text-center text-gray-400">
          <p>Built on Stacks | Secured by Bitcoin</p>
          <p className="text-sm mt-2">BITF Token Ecosystem © 2025</p>
        </div>
      </footer>
    </main>
  );
}
