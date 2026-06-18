/// <reference types="vite/client" />

declare module '@codinix/device-mockup' {
  import { ComponentType, ReactNode } from 'react';

  export interface DeviceProps {
    type?: string;
    color?: string;
    orientation?: string;
    className?: string;
    style?: React.CSSProperties;
    children?: ReactNode;
    [key: string]: unknown;
  }

  export const Device: ComponentType<DeviceProps>;
}
