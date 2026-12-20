interface FireWatchLogoProps {
    className?: string;
}

export function FireWatchLogo({ className = 'h-9 w-9' }: FireWatchLogoProps) {
    return (
        <svg
            viewBox="0 0 256 256"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={className}
            role="img"
            aria-label="FireWatch AI"
        >
            <rect width="256" height="256" rx="52" fill="#FFFFFF" />
            <g transform="translate(20 20) scale(0.844)">
                <path fill="#991B1B" d="M 24 148 V 56 L 56 24 H 148 V 60 H 72 L 60 72 V 148 Z" />
                <path fill="#991B1B" d="M 232 108 V 200 L 200 232 H 108 V 196 H 184 L 196 184 V 108 Z" />
                <path
                    fill="#DC2626"
                    fillRule="evenodd"
                    d="M 134 62 L 176 125 V 158 L 146 188 H 110 L 80 158 V 126 L 104 102 L 116 114 L 134 62 Z M 128 118 L 106 146 L 128 174 L 150 146 Z"
                />
            </g>
        </svg>
    );
}
