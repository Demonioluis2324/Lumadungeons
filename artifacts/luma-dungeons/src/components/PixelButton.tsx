import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const VARIANTS = {
  danger:
    'bg-red-950 border-red-600 text-white hover:bg-red-900 shadow-[0_0_15px_rgba(255,0,0,0.3)]',
  neutral: 'bg-gray-900 border-gray-600 text-white hover:bg-gray-800',
  primary:
    'bg-[#0d0d0d] border-cyan-400 text-cyan-400 hover:bg-cyan-950 hover:scale-110 hover:shadow-[0_0_30px_rgba(0,255,255,0.6)]',
} as const;

const SIZES = {
  md: 'px-8 py-4 text-xl',
  lg: 'px-10 py-5 text-3xl',
} as const;

type PixelButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
};

export function PixelButton({
  variant = 'neutral',
  size = 'md',
  className,
  ...props
}: PixelButtonProps) {
  return (
    <button
      className={cn(
        'border-4 transition-all cursor-pointer',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}
