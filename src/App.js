// src/App.js

import React, { useState, useEffect, createContext, useContext } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { ethers } from 'ethers';
import './App.css';

// --- API Service ---
// src/App.js
const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL
});

// --- Blockchain Setup ---
const provider = new ethers.JsonRpcProvider("https://bsc-testnet-dataseed.bnbchain.org");

const USDT_CONTRACT_ADDRESS = "0x787A697324dbA4AB965C58CD33c13ff5eeA6295F";
const USDC_CONTRACT_ADDRESS = "0x342e3aA1248AB77E319e3331C6fD3f1F2d4B36B1"; 
const ERC20_ABI = [
    "function balanceOf(address) view returns (uint256)",
    "function transfer(address to, uint256 amount) returns (bool)",
    "function decimals() view returns (uint8)"
];

const AuthContext = createContext(null);

const AuthProvider = ({ children }) => {
    const [wallet, setWallet] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        try {
            const storedWallet = localStorage.getItem('wallet');
            if (storedWallet) {
                setWallet(JSON.parse(storedWallet));
            }
        } catch (error) {
            console.error("Failed to parse wallet from localStorage", error);
            localStorage.removeItem('wallet');
        } finally {
            setLoading(false);
        }
    }, []);

    const login = (walletData) => {
        localStorage.setItem('wallet', JSON.stringify(walletData));
        setWallet(walletData);
    };

    const logout = () => {
        localStorage.removeItem('wallet');
        setWallet(null);
    };
    
    const value = { wallet, login, logout, isAuthenticated: !!wallet };
    
    return (
        <AuthContext.Provider value={value}>
            {!loading && children}
        </AuthContext.Provider>
    );
};

const useAuth = () => useContext(AuthContext);


// --- Other components (Create, Login, Import) remain unchanged ---
function CreateWalletPage() {
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const handleCreateWallet = async (e) => {
        e.preventDefault();
        setError('');
        setMessage('');

        if (!name.trim() || !password.trim()) {
            setError("Wallet name and password are required.");
            return;
        }

        try {
            const newWallet = ethers.Wallet.createRandom();
            const walletData = {
                name,
                password,
                address: newWallet.address,
                privateKey: newWallet.privateKey,
                mnemonic: newWallet.mnemonic.phrase,
            };
            
            await api.post('/wallet', walletData);
            setMessage(`Wallet Created! PLEASE SAVE this mnemonic phrase in a secure place: "${newWallet.mnemonic.phrase}"`);
            
        } catch (err) {
            setError(err.response?.data?.error || "An unknown error occurred.");
        }
    };

    return (
        <div className="container">
            <h2>Create a New Wallet</h2>
            <form onSubmit={handleCreateWallet}>
                <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Wallet Name" required autoComplete="off" />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" required />
                <button type="submit">Create Wallet</button>
            </form>
            {error && <p className="error">{error}</p>}
            {message && <p className="message">{message}</p>}
            <p className="nav-link">
                Already have a wallet? <Link to="/login">Log In</Link> or <Link to="/import">Import One</Link>
            </p>
        </div>
    );
}

function LoginPage() {
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const { login } = useAuth();
    const navigate = useNavigate();

    const handleLogin = async (e) => {
        e.preventDefault();
        try {
            const response = await api.post(`/wallet/${name}`, { password });
            login(response.data);
            navigate('/dashboard');
        } catch (err) {
            setError(err.response?.data?.error || "Login failed. Please check your credentials.");
        }
    };

    return (
        <div className="container">
            <h2>Login to Your Wallet</h2>
            <form onSubmit={handleLogin}>
                <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Wallet Name" required />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" required />
                <button type="submit">Login</button>
            </form>
            {error && <p className="error">{error}</p>}
            <p className="nav-link">Don't have a wallet? <Link to="/create">Create One</Link> or <Link to="/import">Import Existing</Link></p>
        </div>
    );
}

function ImportWalletPage() {
    const [mnemonic, setMnemonic] = useState('');
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const navigate = useNavigate();
    const { login } = useAuth();

    const handleImportWallet = async (e) => {
        e.preventDefault();
        setError('');

        if (mnemonic.trim().split(' ').length < 12) {
            setError("Please enter a valid 12, 15, 18, 21, or 24-word mnemonic phrase.");
            return;
        }

        try {
            const importedWallet = ethers.Wallet.fromPhrase(mnemonic.trim());
            
            const walletData = {
                name,
                password,
                address: importedWallet.address,
                privateKey: importedWallet.privateKey,
                mnemonic: importedWallet.mnemonic.phrase,
            };

            await api.post('/wallet', walletData);
            login(walletData);
            navigate('/dashboard'); 

        } catch (err) {
            console.error("Import failed:", err);
            if (err.response?.status === 409) {
                 setError("A wallet with this name already exists. Please choose another name.");
            } else {
                 setError("Import failed. Please check your mnemonic phrase and try again.");
            }
        }
    };

    return (
        <div className="container">
            <h2>Import an Existing Wallet</h2>
            <p>Enter your 12-word (or more) mnemonic phrase to restore your wallet.</p>
            <form onSubmit={handleImportWallet}>
                <textarea
                    value={mnemonic}
                    onChange={e => setMnemonic(e.target.value)}
                    placeholder="Enter your secret recovery phrase"
                    rows="4"
                    required
                ></textarea>
                <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Wallet Name" required autoComplete="off" />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="New Password to encrypt this wallet" required />
                <button type="submit">Import Wallet</button>
            </form>
            {error && <p className="error">{error}</p>}
            <p className="nav-link">Want to start fresh? <Link to="/create">Create a New Wallet</Link></p>
        </div>
    );
}


// --- Component: Dashboard Page --- (*** ALL CHANGES ARE IN THIS COMPONENT ***)
function DashboardPage() {
    const { wallet, logout } = useAuth();
    const [balances, setBalances] = useState({ bnb: '0', usdt: '0', usdc: '0' });
    const [history, setHistory] = useState([]);
    const [recipient, setRecipient] = useState('');
    const [amount, setAmount] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [tokenToSend, setTokenToSend] = useState('BNB'); 

    // This function fetches balances AND history
    const fetchWalletData = async () => {
        if (!wallet) return;
        try {
            setLoading(true);
            
            // --- Fetching Balances (Unchanged) ---
            const bnbBalance = await provider.getBalance(wallet.address);
            const usdtContract = new ethers.Contract(USDT_CONTRACT_ADDRESS, ERC20_ABI, provider);
            const usdtBalanceRaw = await usdtContract.balanceOf(wallet.address);
            const usdtDecimals = await usdtContract.decimals();
            const usdcContract = new ethers.Contract(USDC_CONTRACT_ADDRESS, ERC20_ABI, provider);
            const usdcBalanceRaw = await usdcContract.balanceOf(wallet.address);
            const usdcDecimals = await usdcContract.decimals();
            
            setBalances({
                bnb: ethers.formatEther(bnbBalance),
                usdt: ethers.formatUnits(usdtBalanceRaw, usdtDecimals),
                usdc: ethers.formatUnits(usdcBalanceRaw, usdcDecimals),
            });

            // ==========================================================
            // CHANGE 1: FETCH TRANSACTION HISTORY
            // This line was commented out. It is now active.
            const historyResponse = await api.get(`/history/${wallet.address}`);
            setHistory(historyResponse.data);
            // ==========================================================

        } catch (err) {
            console.error("Failed to fetch wallet data:", err);
            setError("Could not fetch wallet data. Please try refreshing.");
        } finally {
            setLoading(false);
        }
    };
    
    // This useEffect hook runs when the component loads, fetching the initial data
    useEffect(() => {
        fetchWalletData();
    }, [wallet]);

    // Handle the transfer logic
    const handleTransfer = async (e) => {
        e.preventDefault();
        if (!ethers.isAddress(recipient)) {
            setError("Invalid recipient address.");
            return;
        }
        if (parseFloat(amount) <= 0) {
            setError("Amount must be greater than zero.");
            return;
        }

        setLoading(true);
        setError('');
        
        try {
            const signer = new ethers.Wallet(wallet.privateKey, provider);
            let tx;

            if (tokenToSend === 'BNB') {
                const value = ethers.parseEther(amount);
                tx = await signer.sendTransaction({ to: recipient, value: value });
            } 
            else {
                const tokenAddress = tokenToSend === 'USDT' ? USDT_CONTRACT_ADDRESS : USDC_CONTRACT_ADDRESS;
                const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, signer);
                const decimals = await tokenContract.decimals();
                const value = ethers.parseUnits(amount, decimals);
                tx = await tokenContract.transfer(recipient, value);
            }

            await tx.wait();
            alert(`Transfer successful!\nTransaction Hash: ${tx.hash}`);
            
            // This tells the backend to save the transaction
            await api.post(`/tx/${tx.hash}`); 

            // This re-fetches balances and HISTORY after the transfer is complete
            fetchWalletData(); 

            setRecipient('');
            setAmount('');
        } catch (err) {
            console.error("Transfer failed:", err);
            setError(err.reason || "Transfer failed. Check console for details.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="container">
            <div className="dashboard-header">
                <h2>Dashboard</h2>
                <button onClick={logout} className="logout-btn">Logout</button>
            </div>
            
            <div className="wallet-info">
                <p><strong>Wallet:</strong> {wallet.name}</p>
                <p><strong>Address:</strong> {wallet.address}</p>
            </div>

            {/* --- Balances Section (Unchanged) --- */}
            <div className="section">
                <h3>Balances</h3>
                <div className="balances">
                    <div className="balance-card">
                        <p className="token-name">BNB</p>
                        <p className="token-amount">{parseFloat(balances.bnb).toFixed(5)}</p>
                    </div>
                    <div className="balance-card">
                        <p className="token-name">USDT</p>
                        <p className="token-amount">{parseFloat(balances.usdt).toFixed(2)}</p>
                    </div>
                    <div className="balance-card">
                        <p className="token-name">USDC</p>
                        <p className="token-amount">{parseFloat(balances.usdc).toFixed(2)}</p>
                    </div>
                </div>
            </div>
            
            {/* --- Send Assets Section (Unchanged) --- */}
            <div className="section">
                <h3>Send Assets</h3>
                <div className="token-selector">
                    {['BNB', 'USDT', 'USDC'].map(token => (
                        <button 
                            key={token}
                            className={`token-btn ${tokenToSend === token ? 'active' : ''}`}
                            onClick={() => setTokenToSend(token)}
                        >
                            {token}
                        </button>
                    ))}
                </div>
                <form onSubmit={handleTransfer}>
                    <input type="text" value={recipient} onChange={e => setRecipient(e.target.value)} placeholder="Recipient Address" required />
                    <input type="number" step="any" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Amount to Send" required />
                    <button type="submit" disabled={loading}>{loading ? 'Sending...' : `Send ${tokenToSend}`}</button>
                </form>
            </div>

            {/* ========================================================== */}
            {/* CHANGE 2: DISPLAY THE TRANSACTION HISTORY                 */}
            {/* This section was empty. It now contains the logic        */}
            {/* to map over the history array and display each item.     */}
            <div className="section">
                <h3>Transaction History</h3>
                <ul className="history-list">
                    {history.length > 0 ? history.map(tx => (
                        <li key={tx.hash} className="history-item">
                            <div className="details">
                                <a href={`https://testnet.bscscan.com/tx/${tx.hash}`} target="_blank" rel="noopener noreferrer" className="hash">
                                    Hash: {`${tx.hash.substring(0, 6)}...${tx.hash.substring(tx.hash.length - 4)}`}
                                </a>
                                <p>From: {`${tx.from.substring(0, 6)}...${tx.from.substring(tx.from.length - 4)}`}</p>
                                <p>To: {`${tx.to.substring(0, 6)}...${tx.to.substring(tx.to.length - 4)}`}</p>
                                <span className="amount">Amount: {parseFloat(tx.amount).toFixed(4)} {tx.tokenName}</span>
                            </div>
                            <span className={`status ${tx.status === 'Success' ? 'status-success' : 'status-failed'}`}>{tx.status}</span>
                        </li>
                    )) : <p>No transaction history found.</p>}
                </ul>
            </div>
            {/* ========================================================== */}
            
            {loading && <div className="loader"></div>}
            {error && <p className="error">{error}</p>}
        </div>
    );
}

// --- Main App and Routing --- (No changes needed)
function AppRoutes() {
    const { isAuthenticated } = useAuth();
    return (
        <Routes>
            <Route path="/login" element={!isAuthenticated ? <LoginPage /> : <Navigate to="/dashboard" />} />
            <Route path="/create" element={!isAuthenticated ? <CreateWalletPage /> : <Navigate to="/dashboard" />} />
            <Route path="/import" element={!isAuthenticated ? <ImportWalletPage /> : <Navigate to="/dashboard" />} />
            <Route path="/dashboard" element={isAuthenticated ? <DashboardPage /> : <Navigate to="/login" />} />
            <Route path="*" element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} />} />
        </Routes>
    );
}

function App() {
    return (
        <AuthProvider>
            <Router>
                <h1 className="app-header">Crypto Wallet</h1>
                <AppRoutes />
            </Router>
        </AuthProvider>
    );
}

export default App;