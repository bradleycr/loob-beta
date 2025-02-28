export const buttonBase = 'inline-flex items-center justify-center rounded-md font-medium transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed';

export const buttonVariants = {
  primary: 'bg-primary-DEFAULT hover:bg-primary-dark text-white focus:ring-primary-light',
  secondary: 'bg-secondary-DEFAULT hover:bg-secondary-dark text-white focus:ring-secondary-light',
  outline: 'border-2 border-primary-DEFAULT text-primary-DEFAULT hover:bg-primary-light hover:text-primary-dark focus:ring-primary-light',
  ghost: 'text-primary-DEFAULT hover:bg-primary-light focus:ring-primary-light',
};

export const buttonSizes = {
  sm: 'text-sm px-3 py-1.5',
  md: 'text-base px-4 py-2',
  lg: 'text-lg px-6 py-3',
};

export const inputBase = 'block w-full rounded-md border-neutral-300 shadow-sm focus:border-primary-DEFAULT focus:ring-primary-DEFAULT';

export const inputSizes = {
  sm: 'text-sm px-3 py-1.5', 
  md: 'text-base px-4 py-2',
  lg: 'text-lg px-6 py-3',
};

export const inputStates = {
  error: 'border-error-DEFAULT focus:border-error-DEFAULT focus:ring-error-DEFAULT',
  success: 'border-success-DEFAULT focus:border-success-DEFAULT focus:ring-success-DEFAULT',
};

export const modalOverlay = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50';
export const modalContainer = 'bg-white dark:bg-neutral-800 rounded-lg shadow-lg max-w-md w-full mx-4 p-6';  
export const modalTitle = 'text-2xl font-bold mb-4';
export const modalContent = 'text-neutral-600 dark:text-neutral-300';

export const cardBase = 'bg-white dark:bg-neutral-800 rounded-lg shadow-md overflow-hidden';
export const cardHeader = 'px-6 py-4 border-b border-neutral-200 dark:border-neutral-700';
export const cardContent = 'p-6';
export const cardFooter = 'px-6 py-4 border-t border-neutral-200 dark:border-neutral-700';

export const tagBase = 'inline-flex items-center rounded-full px-3 py-1 text-sm font-medium';

export const tagColors = {
  primary: 'bg-primary-light text-primary-dark',
  secondary: 'bg-secondary-light text-secondary-dark',
  neutral: 'bg-neutral-100 text-neutral-700',  
};

export default {
  buttonBase,
  buttonVariants,
  buttonSizes,
  inputBase,
  inputSizes,
  inputStates,
  modalOverlay,
  modalContainer,
  modalTitle,
  modalContent,
  cardBase,
  cardHeader,
  cardContent,
  cardFooter,
  tagBase,
  tagColors,
}; 