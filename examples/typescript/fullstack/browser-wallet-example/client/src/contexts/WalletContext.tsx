import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { createWalletClient, custom } from 'viem';
import { baseSepolia } from 'viem/chains';
import type { Hex } from 'viem';
import { isAllowed, isConnected, getAddress, requestAccess, getNetwork, setAllowed, WatchWalletChanges, signAuthEntry, signTransaction } from '@stellar/freighter-api';
import type { Signer } from 'x402-axios';

async function mySignAuthEntry(authEntry: string) {
  const thing = await signAuthEntry(authEntry);
  return {
    signedAuthEntry: thing.signedAuthEntry!.toString('base64'),
    signerAddress: thing.signerAddress,
  }
}

interface ModError {
  message: string,    // general description message returned to the client app
  code: number,       // unique error code
  ext?: Array<string>  // optional extended details
}

type ModSignAuthEntry = (
  authEntry: string,
  opts?: {
    networkPassphrase?: string,
    address?: string
  }) =>
  Promise<{
    signedAuthEntry: string;
    signerAddress: string;
  } & {
    error?: ModError
  }>

interface WalletContextType {
  isConnected: boolean;
  address: Hex | string | null;
  walletClient: Signer | null;
  network: string | null;
  error: string | null;
  isConnecting: boolean;
  connectWallet: () => Promise<void>;
  disconnectWallet: () => void;
}

const WalletContext = createContext<WalletContextType | undefined>(undefined);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [isFreighterConnected, setIsFreighterConnected] = useState(false);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletClient, setWalletClient] = useState<Signer | null>(null);
  const [walletNetwork, setWalletNetwork] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  // Check if wallet is already connected on mount
  useEffect(() => {
    checkConnection();
  }, []);

  const checkConnection = async () => {
    const isAppAllowed = await isAllowed();
    if (isAppAllowed.isAllowed) {
      try {
        const addressObj = await getAddress();
        if (addressObj.error) {
          throw new Error(addressObj.error)
        }

        const networkObj = await getNetwork();
        if (networkObj.error) {
          throw new Error(addressObj.error);
        }

        setWalletAddress(addressObj.address);
        setWalletNetwork(networkObj.network);
        setWalletClient({
          address: addressObj.address,
          signTransaction,
          // @ts-ignore
          signAuthEntry: signAuthEntry as ModSignAuthEntry,
        })
        setIsFreighterConnected(true);
      } catch (err) {
        console.error('Failed to check wallet connection:', err);
      }
    }
  };

  const connectWallet = useCallback(async () => {
    setError(null);
    setIsConnecting(true);

    try {
      const isAppConnected = await isConnected()
      if (!isAppConnected.isConnected) {
        throw new Error('Please install the Freighter wallet');
      }

      // Request account permission
      const isAppAllowed = await setAllowed();
      if (!isAppAllowed.isAllowed || isAppAllowed.error) {
        throw new Error(isAppAllowed.error || 'Error allowing app');
      }

      // Check if on correct network (Stellar testnet)
      const networkObj = await getNetwork();
      if (networkObj.error) {
        throw new Error(networkObj.error)
      }

      const testnetNetworkPassphrase = 'Test SDF Network ; September 2015';
      if (networkObj.networkPassphrase !== testnetNetworkPassphrase) {
        throw new Error('Please connect freighter to testnet');
      }

      // Request the user's address
      const addressObj = await getAddress();
      if (addressObj.error) {
        throw new Error(addressObj.error);
      }

      setWalletAddress(addressObj.address);
      setWalletNetwork(networkObj.network);
      setWalletClient({
        address: addressObj.address,
        signTransaction,
        signAuthEntry: mySignAuthEntry,
      })
      setIsFreighterConnected(true);
    } catch (err: any) {
      setError(err.message || 'Failed to connect wallet');
      console.error('Wallet connection error:', err);
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const disconnectWallet = useCallback(() => {
    setWalletAddress(null);
    setWalletClient(null)
    setIsFreighterConnected(false);
    setError(null);
  }, []);

  // Listen for account changes
  useEffect(() => {
    const handleAddressChanged = (address: string) => {
      if (address !== walletAddress) {
        setWalletAddress(address);
        setWalletClient({
          address,
          signTransaction,
          // @ts-ignore
          signAuthEntry: signAuthEntry as ModSignAuthEntry,
        })
      }
    }

    const handleNetworkChanged = (network: string, networkPassphrase: string) => {
      const testnetNetworkPassphrase = 'Test SDF Network ; September 2015';
      if (walletNetwork !== network) {
        if (networkPassphrase === testnetNetworkPassphrase) {
          setWalletNetwork(network);
        } else {
          setWalletNetwork(null)
          setError('Please conect freighter to testnet')
        }
      }
    };

    const Watcher = new WatchWalletChanges(3000);
    Watcher.watch((watcherResults) => {
      handleAddressChanged(watcherResults.address);
      handleNetworkChanged(watcherResults.network, watcherResults.networkPassphrase);
    })

    return () => {
      Watcher.stop()
    };
  }, [walletAddress, disconnectWallet]);

  const value: WalletContextType = {
    isConnected: isFreighterConnected,
    address: walletAddress,
    walletClient,
    network: walletNetwork,
    error,
    isConnecting,
    connectWallet,
    disconnectWallet,
  };

  return (
    <WalletContext.Provider value={value}>
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const context = useContext(WalletContext);
  if (context === undefined) {
    throw new Error('useWallet must be used within a WalletProvider');
  }
  return context;
}
