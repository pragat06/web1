import React, { useState } from 'react';

function Dashboard({username, address, balance, handleLogout, handleLinkWallet, loading, error  }) {
   const [tempAddressInput, setTempAddressInput] = useState(''); // New state for linking wallet

  const handleLinkClick = () => {
    if (tempAddressInput) {
      handleLinkWallet(tempAddressInput);
      setTempAddressInput(''); // Clear input after attempting to link
    } else {
      alert("Please enter a wallet address to link.");
    }
  };
  return (
    <div className="dashboard">
      <h1>Welcome, {username}!</h1> {/* Display username */}
      <p><strong>Network:</strong> BSC Testnet</p>
      {address ? (
        <>
          <p><strong>Linked Address:</strong> {address}</p>
          <p><strong>Balance:</strong> {balance !== null ? `${balance} tBNB` : 'Fetching balance...'}</p>
        </>
      ) : (
        <>
          <p>No wallet address linked yet.</p>
          <div className="link-wallet-section">
            <input
              type="text"
              value={tempAddressInput}
              onChange={(e) => setTempAddressInput(e.target.value)}
              placeholder="Enter BSC Testnet address (0x...)"
              className="wallet-input" // Reuse styling
            />
            <button onClick={handleLinkClick} className="connect-button" disabled={loading}>
              {loading ? 'Linking...' : 'Link Wallet'}
            </button>
            {error && <p className="error-message">{error}</p>}
          </div>
        </>
      )}
      <button onClick={handleLogout} className="connect-button">
        Logout
      </button>
    </div>
  );
}
export default Dashboard;