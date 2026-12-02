import { Buffer } from "buffer";
globalThis.Buffer = globalThis.Buffer || Buffer;

import { StrictMode, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./styles.css";
import App from "./App.jsx";

function Root() {
  // Wallet Standard finds Phantom, Solflare, Backpack and others automatically.
  const wallets = useMemo(() => [], []);
  return (
    <WalletProvider wallets={wallets} autoConnect>
      <WalletModalProvider>
        <App />
      </WalletModalProvider>
    </WalletProvider>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
