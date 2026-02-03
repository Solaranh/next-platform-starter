import '../../styles/globals.css';

export const metadata = {
    title: {
        template: '%s | Fundacja PUP',
        default: 'Dotacje PUP 2025'
    }
};

export default function PupLayout({ children }) {
    return (
        <html lang="pl">
            <head>
                <link rel="icon" href="/favicon.svg" sizes="any" />
            </head>
            <body className="antialiased">
                {children}
            </body>
        </html>
    );
}
