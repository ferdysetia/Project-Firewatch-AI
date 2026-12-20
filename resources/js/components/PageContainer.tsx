import type { ReactNode } from 'react';

export type ContainerVariant = 'default' | 'header' | 'auth' | 'centered';

interface PageContainerProps {
    variant?: ContainerVariant;
    as?: 'div' | 'main' | 'section';
    className?: string;
    children: ReactNode;
}

/**
 * Primary responsive layout container differentiating sizing and spacing
 * across Smartphone (< 640px), Tablet (640px - 1023px), and Desktop (1024px+).
 */
const VARIANT_CLASSES: Record<ContainerVariant, string> = {
    default: [
        'mx-auto w-full',
        // Smartphone: full-width compact spacing
        'px-3.5 py-4',
        // Tablet (sm/md): structured container with balanced padding
        'sm:max-w-3xl sm:px-5 sm:py-6 md:max-w-5xl md:px-6',
        // Desktop (lg+): spacious corporate command container
        'lg:max-w-7xl lg:px-8 lg:py-7',
    ].join(' '),
    header: ['mx-auto w-full', 'px-3.5', 'sm:max-w-3xl sm:px-5 md:max-w-5xl md:px-6', 'lg:max-w-7xl lg:px-8'].join(' '),
    auth: [
        'mx-auto w-full',
        'px-3.5 py-5',
        'sm:max-w-xl sm:px-6 sm:py-8 md:max-w-4xl md:px-8',
        'lg:max-w-6xl xl:max-w-[1260px]',
    ].join(' '),
    centered: [
        'mx-auto w-full',
        'px-3.5 py-6',
        'sm:max-w-2xl sm:px-5 sm:py-8 md:max-w-4xl md:px-6',
        'lg:max-w-5xl lg:px-8',
    ].join(' '),
};

export function PageContainer({
    variant = 'default',
    as: Component = 'div',
    className = '',
    children,
}: PageContainerProps) {
    return <Component className={`${VARIANT_CLASSES[variant]} ${className}`.trim()}>{children}</Component>;
}
