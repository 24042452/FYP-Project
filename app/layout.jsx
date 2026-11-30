// Feature: Portal layout | root HTML page: the font and the site title
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
    variable: "--font-inter",
    subsets: ["latin"],
    display: "swap",
});

export const metadata = {
    title: "Merchant Portal",
    description: "See your sales, check what reaches your bank, and get plain answers to your money questions.",
};

export default function RootLayout({ children }) {
    return (<html lang="en">
      <body className={`${inter.variable} font-sans antialiased`}>
        {children}
      </body>
    </html>);
}
