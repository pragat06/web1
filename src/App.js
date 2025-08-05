// src/App.js

import React, { useState, useEffect, createContext, useContext } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { ethers } from 'ethers';

// ===================================================================================
// 1. CONFIGURATION AND SETUP
// ===================================================================================

// --- API Service ---
// Configure an Axios instance to communicate with your backend
const api = axios.create({ baseURL: 'http://localhost:5000/api' });

// --- Blockchain Setup ---
// Provider to connect to the BSC Testnet
const provider = new ethers.JsonRpcProvider("https://bsc-testnet-dataseed.bnbchain.org");

// Contract addresses and ABI (Application Binary Interface) for tokens
const USDT_CONTRACT_ADDRESS = "0x787A697324dbA4AB965C58CD33c13ff5eeA6295F";
const USDC_CONTRACT_ADDRESS = "0x342e3aA1248AB77E319e3331C6fD3f1F2d4B36B1"; // Example, adjust if needed
const ERC20_ABI = [
    "function balanceOf(address) view returns (uint256)",
    "function transfer(address to, uint256 amount) returns (bool)",
    "function decimals() view returns (uint8)"
];

// ===================================================================================
// 2. AUTHENTICATION CONTEXT (FOR SESSION MANAGEMENT)
// ===================================================================================
const AuthContext = createContext(null);

const AuthProvider = ({ children }) => {
    const [wallet, setWallet] = useState(null);
    const [loading, setLoading] = useState(true);

    // Check for a saved session in localStorage when the app loads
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
            setLoading(false); // Stop loading once session is checked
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

    // The value passed to the provider includes the wallet state and auth functions
    const value = { wallet, login, logout, isAuthenticated: !!wallet };
    
    // Don't render children until the session check is complete
    return (
        <AuthContext.Provider value={value}>
            {!loading && children}
        </AuthContext.Provider>
    );
};

// Custom hook to easily access auth context from any component
const useAuth = () => useContext(AuthContext);


// ===================================================================================
// 3. PAGE COMPONENTS
// ===================================================================================

// --- Component: Create Wallet Page ---
function CreateWalletPage() {
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const navigate = useNavigate();

    const handleCreateWallet = async (e) => {
        e.preventDefault();
        setError('');
        setMessage('');

        if (!name.trim() || !password.trim()) {
            setError("Wallet name and password are required.");
            return;
        }

        try {
            // Generate a new random wallet on the client-side
            const newWallet = ethers.Wallet.createRandom();
            const walletData = {
                name,
                password,
                address: newWallet.address,
                privateKey: newWallet.privateKey,
                mnemonic: newWallet.mnemonic.phrase,
            };

            // Send the new wallet data to the backend to be saved
            await api.post('/wallet', walletData);

            // IMPORTANT: Show the mnemonic to the user to save. This is critical.
            setMessage(`Wallet Created! PLEASE SAVE this mnemonic phrase in a secure place: "${newWallet.mnemonic.phrase}"`);
            // In a real app, you would force the user to confirm they've saved it.
            
        } catch (err) {
            setError(err.response?.data?.error || "An unknown error occurred.");
        }
    };

    return (
        <div className="container">
            <h2>Create a New Wallet</h2>
            <form onSubmit={handleCreateWallet}>
                <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Wallet Name" required />
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" required />
                <button type="submit">Create Wallet</button>
            </form>
            {error && <p className="error">{error}</p>}
            {message && <p className="message">{message}</p>}
            <p>Already have a wallet? <Link to="/login">Log In</Link></p>
        </div>
    );
}


// --- Component: Login Page ---
function LoginPage() {
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const { login } = useAuth();
    const navigate = useNavigate();

    const handleLogin = async (e) => {
        e.preventDefault();
        try {
            // Request wallet data from backend using name and password
            const response = await api.post(`/wallet/${name}`, { password });
            login(response.data); // On success, save wallet data to context/localStorage
            navigate('/dashboard'); // Redirect to the dashboard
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
            <p>Don't have a wallet? <Link to="/create">Create One</Link></p>
        </div>
    );
}

// --- Component: Dashboard Page ---
function DashboardPage() {
    const { wallet, logout } = useAuth();
    const [balances, setBalances] = useState({ bnb: '0', usdt: '0' });
    const [history, setHistory] = useState([]);
    const [recipient, setRecipient] = useState('');
    const [amount, setAmount] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    
    const fetchWalletData = async () => {
        if (!wallet) return;
        try {
            // Fetch Native Balance (BNB)
            const bnbBalance = await provider.getBalance(wallet.address);

            // Fetch Token Balance (USDT)
            const usdtContract = new ethers.Contract(USDT_CONTRACT_ADDRESS, ERC20_ABI, provider);
            const usdtBalance = await usdtContract.balanceOf(wallet.address);
            const usdtDecimals = await usdtContract.decimals();
            
            setBalances({
                bnb: ethers.formatEther(bnbBalance),
                usdt: ethers.formatUnits(usdtBalance, usdtDecimals),
            });

            // Fetch Transaction History from backend
            const historyResponse = await api.get(`/history/${wallet.address}`);
            setHistory(historyResponse.data);
        } catch (err) {
            console.error("Failed to fetch wallet data:", err);
            setError("Could not fetch wallet data.");
        }
    };
    
    useEffect(() => {
        fetchWalletData();
    }, [wallet]);


    const handleTransfer = async (e) => {
        e.preventDefault();
        if (!recipient || !amount) {
            setError("Recipient and amount are required.");
            return;
        }

        setLoading(true);
        setError('');
        
        try {
            // Create a signer object with the user's private key to sign the transaction
            const signer = new ethers.Wallet(wallet.privateKey, provider);
            const usdtContract = new ethers.Contract(USDT_CONTRACT_ADDRESS, ERC20_ABI, signer);
            const usdtDecimals = await usdtContract.decimals();

            // Convert the amount to the correct unit (e.g., wei for ETH, smallest unit for tokens)
            const amountToSend = ethers.parseUnits(amount, usdtDecimals);
            
            // Send the transaction
            const tx = await usdtContract.transfer(recipient, amountToSend);
            await tx.wait(); // Wait for the transaction to be mined

            alert("Transfer successful! Transaction hash: " + tx.hash);

            // Log the successful transaction to our backend
            await api.post(`/tx/${tx.hash}`);

            // Refresh balances and history
            fetchWalletData();
            setRecipient('');
            setAmount('');
        } catch (err) {
            console.error("Transfer failed:", err);
            setError("Transfer failed. Check console for details.");
            alert("Transfer failed.");
        } finally {
            setLoading(false);
        }
    };


    return (
        <div className="container">
            <div className="header">
                <h2>Dashboard</h2>
                <button onClick={logout}>Logout</button>
            </div>
            <p><strong>Wallet:</strong> {wallet.name}</p>
            <p><strong>Address:</strong> {wallet.address}</p>

            <div className="section">
                <h3>Balances</h3>
                <p>BNB: {parseFloat(balances.bnb).toFixed(5)}</p>
                <p>USDT: {parseFloat(balances.usdt).toFixed(2)}</p>
            </div>
            
            <div className="section">
                <h3>Send USDT</h3>
                <form onSubmit={handleTransfer}>
                    <input type="text" value={recipient} onChange={e => setRecipient(e.target.value)} placeholder="Recipient Address" required />
                    <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Amount to Send" required />
                    <button type="submit" disabled={loading}>{loading ? 'Sending...' : 'Send USDT'}</button>
                </form>
            </div>

            <div className="section">
                <h3>Transaction History</h3>
                <button onClick={fetchWalletData}>Refresh History</button>
                <ul>
                    {history.length > 0 ? history.map(tx => (
                        <li key={tx.hash}>
                            <strong>Hash:</strong> {tx.hash.substring(0, 10)}... | 
                            <strong>Amount:</strong> {parseFloat(tx.amount).toFixed(3)} {tx.tokenName} |
                            <strong>Status:</strong> {tx.status}
                        </li>
                    )) : <p>No transactions found.</p>}
                </ul>
            </div>
            {error && <p className="error">{error}</p>}
        </div>
    );
}

// ===================================================================================
// 4. APP ROUTER AND MAIN COMPONENT
// ===================================================================================

// --- Component: Application Router ---
// This component decides which page to show based on the login status
function AppRoutes() {
    const { isAuthenticated } = useAuth();
    return (
        <Routes>
            <Route path="/login" element={!isAuthenticated ? <LoginPage /> : <Navigate to="/dashboard" />} />
            <Route path="/create" element={!isAuthenticated ? <CreateWalletPage /> : <Navigate to="/dashboard" />} />
            <Route path="/dashboard" element={isAuthenticated ? <DashboardPage /> : <Navigate to="/login" />} />
            {/* Redirect any other path to the appropriate starting page */}
            <Route path="*" element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} />} />
        </Routes>
    );
}

// --- The Main App Component ---
function App() {
    // The AuthProvider wraps the router, making session data available everywhere
    return (
        <AuthProvider>
            <Router>
                <h1>My Crypto Wallet</h1>
                <AppRoutes />
            </Router>
        </AuthProvider>
    );
}

export default App;