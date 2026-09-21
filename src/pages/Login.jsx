import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import LanternIcon from '../components/LanternIcon';
import styles from './Login.module.css';

export default function Login() {
  const { login, emailSignIn, emailSignUp } = useAuth();
  const [mode, setMode]         = useState(null); // null | 'signin' | 'signup'
  const [name, setName]         = useState('');
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [working, setWorking]   = useState(false);

  const handleEmail = async () => {
    setError('');
    if (!email.trim() || !password.trim()) { setError('Email and password are required.'); return; }
    if (mode === 'signup' && !name.trim()) { setError('Please enter your name.'); return; }
    setWorking(true);
    try {
      if (mode === 'signup') await emailSignUp(email.trim(), password, name.trim());
      else                   await emailSignIn(email.trim(), password);
    } catch (e) {
      setError(friendlyError(e.code));
      setWorking(false);
    }
  };

  const reset = () => { setMode(null); setError(''); setEmail(''); setPassword(''); setName(''); };

  return (
    <div className={styles.wrapper}>
      <div className={styles.lanternGlow} />

      <div className={styles.card}>
        <div className={styles.ornament}>
          <span className={styles.star}>✦</span>
          <span className={styles.line} />
          <span className={styles.star}>✦</span>
        </div>

        <div className={styles.lanternIcon}><LanternIcon /></div>

        <h1 className={styles.title}>The Goldenest Lantern</h1>
        <p className={styles.subtitle}><em>Your oracle for the Crescent City</em></p>

        <div className={styles.divider}><span>✦ New Orleans ✦</span></div>

        <p className={styles.tagline}>
          Every trip guided by memory, magic, and a little mystery.
          Sign in to consult the lantern.
        </p>

        {/* Google */}
        <button className={styles.googleBtn} onClick={login}>
          <GoogleIcon />
          Sign in with Google
        </button>

        {/* Or divider */}
        <div className={styles.orDivider}><span>or</span></div>

        {/* Email/password area */}
        {!mode ? (
          <div className={styles.emailBtns}>
            <button className={styles.emailBtn} onClick={() => setMode('signin')}>
              Sign in with Email
            </button>
            <button className={styles.emailBtn} onClick={() => setMode('signup')}>
              Create an Account
            </button>
          </div>
        ) : (
          <div className={styles.emailForm}>
            <p className={styles.formHeading}>
              {mode === 'signup' ? 'Create an Account' : 'Sign In with Email'}
            </p>

            {mode === 'signup' && (
              <input
                className={`form-input ${styles.emailInput}`}
                type="text"
                placeholder="Your name"
                value={name}
                onChange={e => setName(e.target.value)}
                autoFocus
              />
            )}
            <input
              className={`form-input ${styles.emailInput}`}
              type="email"
              placeholder="Email address"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoFocus={mode === 'signin'}
            />
            <input
              className={`form-input ${styles.emailInput}`}
              type="password"
              placeholder="Password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleEmail()}
            />

            {error && <p className={styles.formError}>{error}</p>}

            <button className={styles.googleBtn} onClick={handleEmail} disabled={working}>
              {working ? '✦ …' : mode === 'signup' ? '✦ Create Account' : '✦ Sign In'}
            </button>
            <button className={styles.backBtn} onClick={reset}>← Back</button>
          </div>
        )}

        <div className={styles.ornamentBottom}>
          <span className={styles.star}>✦</span>
          <span className={styles.line} />
          <span className={styles.moon}>☽</span>
          <span className={styles.line} />
          <span className={styles.star}>✦</span>
        </div>
      </div>
    </div>
  );
}

function friendlyError(code) {
  switch (code) {
    case 'auth/invalid-email':            return "That doesn't look like a valid email.";
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':       return 'Email or password is incorrect.';
    case 'auth/email-already-in-use':     return 'An account with this email already exists.';
    case 'auth/weak-password':            return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':        return 'Too many attempts. Please try again later.';
    default:                              return 'Something went wrong. Please try again.';
  }
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
      <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z" fill="#4285F4"/>
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z" fill="#34A853"/>
      <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z" fill="#FBBC05"/>
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z" fill="#EA4335"/>
    </svg>
  );
}
