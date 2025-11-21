import React, { useState, useEffect } from 'react';
import { WalletConnect } from './components/WalletConnect';
import { useWallet } from './contexts/WalletContext';
import { api, updateApiClient, type PaymentOption, type PremiumService, type PriceData, type Session } from './services/api';
import './App.css';

function App() {
  const { address, network, walletClient } = useWallet();
  const [serverStatus, setServerStatus] = useState<string>('checking...');
  const [paymentOptions, setPaymentOptions] = useState<PaymentOption[]>([]);
  const [premiumServices, setPremiumServices] = useState<PremiumService[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState<string | null>(null);
  const [sessionInput, setSessionInput] = useState<string>('');
  const [validationResult, setValidationResult] = useState<any>(null);
  const [premiumSessionInput, setPremiumSessionInput] = useState<string>('');
  const [weatherZipCode, setWeatherZipCode] = useState<number | null>(null);
  const [premiumResult, setPremiumResult] = useState<any>(null);

  // Update API client when wallet changes
  useEffect(() => {
    updateApiClient(walletClient);
  }, [address]);

  // Check server health on mount
  useEffect(() => {
    checkServerHealth();
    loadPaymentOptions();
    loadActiveSessions();
    loadPremiumServices();
  }, []);

  const checkServerHealth = async () => {
    try {
      const health = await api.getHealth();
      setServerStatus(`✅ Connected to ${health.config.network}`);
    } catch (error) {
      setServerStatus('❌ Server offline');
    }
  };

  const loadPaymentOptions = async () => {
    try {
      const data = await api.getPaymentOptions();
      setPaymentOptions(data.options);
    } catch (error) {
      console.error('Failed to load payment options:', error);
    }
  };

  const loadPremiumServices = async () => {
    try {
      const data = await api.getPremiumServices();
      setPremiumServices(data.services);
    } catch (error) {
      console.error('Failed to load premium services:', error);
    }
  }

  const loadActiveSessions = async () => {
    try {
      const data = await api.getActiveSessions();
      setSessions(data.sessions);
    } catch (error) {
      console.error('Failed to load sessions:', error);
    }
  };

  const handle24HourSession = async () => {
    setLoading('session');
    try {
      const result = await api.purchase24HourSession();
      await loadActiveSessions();
      setValidationResult({
        type: 'success',
        message: result.message,
        session: result.session,
      });
    } catch (error: any) {
      setValidationResult({
        type: 'error',
        message: error.message || 'Failed to purchase session',
      });
    } finally {
      setLoading(null);
    }
  };

  const handleOneTimeAccess = async () => {
    setLoading('onetime');
    try {
      const result = await api.purchaseOneTimeAccess();
      await loadActiveSessions();
      setValidationResult({
        type: 'success',
        message: result.message,
        access: result.access,
      });
    } catch (error: any) {
      setValidationResult({
        type: 'error',
        message: error.message || 'Failed to purchase access',
      });
    } finally {
      setLoading(null);
    }
  };

  const validateSession = async () => {
    if (!sessionInput.trim()) {
      setValidationResult({
        type: 'error',
        message: 'Please enter a session ID',
      });
      return;
    }

    try {
      const result = await api.validateSession(sessionInput);
      setValidationResult(result);
      if (result.valid && result.session?.type === 'onetime') {
        // Refresh sessions since one-time was just used
        await loadActiveSessions();
      }
    } catch (error: any) {
      setValidationResult({
        type: 'error',
        message: error.message || 'Failed to validate session',
      });
    }
  };

  const getWeather = async () => {
    if (!weatherZipCode) {
      setPremiumResult({
        type: 'error',
        message: 'Please enter a U.S. zip code',
      });
      return;
    }

    setLoading("weather");
    try {
      const result = await api.getWeather(weatherZipCode);
      setPremiumResult(result);
    } catch (error: any) {
      setPremiumResult({
        type: 'error',
        message: error.message || 'Failed to retrieve weather',
      });
    } finally {
      setLoading(null)
    }
  }

  const getQuote = async () => {
    setLoading('quote')
    try {
      const result = await api.getQuote();
      setPremiumResult(result)
    } catch (error: any) {
      setPremiumResult({
        type: 'error',
        message: error.message || 'Failed to inspire',
      });
    } finally {
      setLoading(null)
    }
  }

  const getPrices = async () => {
    setLoading('prices')
    try {
      const result = await api.getPrices();
      setPremiumResult(result)
    } catch (error: any) {
      setPremiumResult({
        type: 'error',
        message: error.message || 'Failed to cash in',
      });
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="app">
      <header>
        <h1>x402 Payment Template</h1>
        <p>Build your own payment-enabled app with this starter template</p>
        <div className="server-status">{serverStatus}</div>
      </header>

      <main>
        <section className="wallet-section">
          <h2>1. Connect Your Wallet</h2>
          <WalletConnect />
        </section>

        <section className="payment-section">
          <h2>2. Payment Options and Premium Services</h2>
          <div className="payment-grid">
            {paymentOptions.map((option) => (
              <div key={option.endpoint} className="payment-card">
                <h3>{option.name}</h3>
                <p className="price">{option.price}</p>
                <p className="description">{option.description}</p>

                {option.endpoint === '/api/pay/session' && (
                  <button
                    onClick={handle24HourSession}
                    disabled={loading === 'session'}
                    className="action-btn"
                  >
                    {loading === 'session' ? 'Processing...' : 'Purchase 24-Hour Session'}
                  </button>
                )}

                {option.endpoint === '/api/pay/onetime' && (
                  <button
                    onClick={handleOneTimeAccess}
                    disabled={loading === 'onetime'}
                    className="action-btn"
                  >
                    {loading === 'onetime' ? 'Processing...' : 'Purchase One-Time Access'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className='premium-section'>
          <h2>2a. Premium Services</h2>
          <div className="payment-grid">
            {premiumServices.map((service) => (
              <div key={service.endpoint} className='payment-card'>
                <h3>{service.name}</h3>
                <p className="price">{service.price}</p>
                <p className="description">{service.description}</p>

                {service.endpoint === '/api/premium/weather' && (
                  <div className='premium-action'>
                    <input
                      type="number"
                      placeholder="Zip code"
                      value={weatherZipCode as number}
                      onChange={(e) => setWeatherZipCode(parseInt(e.target.value))}
                      onKeyPress={(e) => e.key === 'Enter' && getWeather()}
                      className="premium-input"
                    />
                    <button
                      onClick={getWeather}
                      disabled={loading === 'weather'}
                      className='premium-btn'
                    >
                      {loading === 'weather' ? 'Processing...' : service.buttonText}
                    </button>
                  </div>
                )}
                {service.endpoint === '/api/premium/quote' && (
                  <button
                    onClick={getQuote}
                    disabled={loading === 'quote'}
                    className='action-btn'
                  >
                    {loading === 'quote' ? 'Processing...' : service.buttonText}
                  </button>
                )}
                {service.endpoint === '/api/premium/prices' && (
                  <button
                    onClick={getPrices}
                    disabled={loading === 'prices'}
                    className='action-btn'
                  >
                    {loading === 'prices' ? 'Processing...' : service.buttonText}
                  </button>
                )}
              </div>
            ))}
          </div>

          {premiumResult && (
            <div className={`premium-result ${premiumResult.type || (premiumResult.success ? 'success' : 'error')}`}>
              {premiumResult.message && <p>{premiumResult.message}</p>}
              {premiumResult.error && <p>❌ {premiumResult.error}</p>}
              {premiumResult.success && (
                <div>
                  <p>✅ Your premium results!</p>
                  {premiumResult.report && (
                    <div className="premium-details">
                        <p><strong>Weather:</strong> {premiumResult.report.weather}</p>
                        <p><strong>Temperature:</strong> {premiumResult.report.temperature}° F</p>
                        <p><strong>Zip Code:</strong> {premiumResult.report.zip}</p>
                    </div>
                  )}
                  {premiumResult.quote && (
                    <div className="premium-details">
                        <p><strong>Quote ID:</strong> {premiumResult.quote.id}</p>
                        <p><strong>Temperature:</strong> {premiumResult.quote.quote}</p>
                        <p><strong>Zip Code:</strong> {premiumResult.quote.author}</p>
                    </div>
                  )}
                  {premiumResult.prices && (
                    <div className="premium-details">
                      <table className="premium-table">
                        <tr>
                          <th>Token</th>
                          <th>Price (USD)</th>
                          <th>Timestamp</th>
                        </tr>
                      {Object.entries(premiumResult.prices as Record<string, PriceData>).map(([code, price]) => (
                        <tr>
                          <td><strong>{code.toUpperCase()}</strong></td>
                          <td>${parseInt(price.price) / 1e14}</td>
                          <td>{new Date(parseInt(price.timestamp) * 1e3).toLocaleString()}</td>
                        </tr>
                      ))}
                      </table>
                    </div>
                  )}
                  <p>Wasn't that worth every penny!</p>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="validation-section">
          <h2>3. Validate Session</h2>
          <div className="session-validator">
            <input
              type="text"
              placeholder="Enter session ID"
              value={sessionInput}
              onChange={(e) => setSessionInput(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && validateSession()}
              className="session-input"
            />
            <button onClick={validateSession} className="validate-btn">
              Check Session
            </button>
          </div>

          {validationResult && (
            <div className={`validation-result ${validationResult.type || (validationResult.valid ? 'success' : 'error')}`}>
              {validationResult.message && <p>{validationResult.message}</p>}
              {validationResult.error && <p>❌ {validationResult.error}</p>}
              {validationResult.valid && (
                <div>
                  <p>✅ Session is valid!</p>
                  {validationResult.session && (
                    <div className="session-details">
                      <p><strong>Type:</strong> {validationResult.session.type}</p>
                      <p><strong>Created:</strong> {new Date(validationResult.session.createdAt).toLocaleString()}</p>
                      <p><strong>Expires:</strong> {new Date(validationResult.session.expiresAt).toLocaleString()}</p>
                      {validationResult.session.remainingTime && (
                        <p><strong>Remaining:</strong> {Math.floor(validationResult.session.remainingTime / 1000 / 60)} minutes</p>
                      )}
                    </div>
                  )}
                </div>
              )}
              {validationResult.session && !validationResult.valid && (
                <div className="session-details">
                  <p><strong>Session ID:</strong> {validationResult.session.id}</p>
                  <p><strong>Type:</strong> {validationResult.session.type}</p>
                  <p><strong>Status:</strong> {validationResult.error}</p>
                </div>
              )}
              {validationResult.access && (
                <div className="access-details">
                  <p><strong>Access ID:</strong> {validationResult.access.id}</p>
                  <p><strong>Valid for:</strong> {validationResult.access.validFor}</p>
                </div>
              )}
            </div>
          )}
        </section>

        {sessions.length > 0 && (
          <section className="sessions-section">
            <h2>Active Sessions</h2>
            <div className="sessions-list">
              {sessions.map((session) => (
                <div key={session.id} className="session-item">
                  <code>{session.id}</code>
                  <span className={`session-type ${session.type}`}>{session.type}</span>
                  <span className="session-expires">
                    Expires: {new Date(session.expiresAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer>
        <p>
          This simplified example demonstrates two payment models: 24-hour session access and one-time payments.
          Each purchase requires approval in wallet.
        </p>
        <div className="builder-resources">
          <h3>🛠️ Build with x402</h3>
          <p>This is a template to help you build your own payment-enabled applications!</p>
          <div className="resource-links">
            <a href="https://x402.org" target="_blank" rel="noopener noreferrer">
              📚 x402 Documentation
            </a>
            <a href="https://github.com/coinbase/x402" target="_blank" rel="noopener noreferrer">
              💻 GitHub Repository
            </a>
            <a href="https://discord.gg/invite/cdp" target="_blank" rel="noopener noreferrer">
              💬 Discord Community
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
