import { AlertType } from './alert.interface';

export interface ResolvedError {
  severity: AlertType;
  dismissible: boolean;
  retry: boolean;
  title?: string;
  message?: string;
  translationOptions?: Record<string, string | number>;
  subTitle?: string;
  errorId?: string;
}
