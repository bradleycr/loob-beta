import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

// Define the base component props interface
interface BaseComponentProps {
  id: string;
  style?: any;
  className?: string;
  animation?: 'fade' | 'slide' | 'expand';
  onInteraction?: (data: any) => void;
}

// Define specific component props
interface ButtonProps extends BaseComponentProps {
  label: string;
  variant?: 'primary' | 'secondary' | 'subtle';
  icon?: string;
  action?: () => void;
}

interface CardProps extends BaseComponentProps {
  title: string;
  description: string;
  image?: string;
  actions?: Array<{
    label: string;
    action: () => void;
  }>;
}

interface ModalProps extends BaseComponentProps {
  title: string;
  content: React.ReactNode;
  isOpen: boolean;
  onClose: () => void;
}

// Component definitions
const Button: React.FC<ButtonProps> = ({ 
  label, 
  variant = 'primary', 
  icon, 
  action, 
  animation,
  className = '' 
}) => {
  const variants = {
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -20 }
  };

  const getVariantStyle = () => {
    switch (variant) {
      case 'primary':
        return 'bg-[#ff9494]/20 hover:bg-[#ff9494]/30 text-[#ff9494]';
      case 'secondary':
        return 'bg-[#2a2b36] hover:bg-[#32333e] text-gray-300';
      case 'subtle':
        return 'bg-transparent hover:bg-[#2a2b36] text-gray-400';
      default:
        return 'bg-[#2a2b36] hover:bg-[#32333e] text-gray-300';
    }
  };

  return (
    <motion.button
      className={`px-4 py-2 rounded-lg transition-colors flex items-center gap-2 ${getVariantStyle()} ${className}`}
      variants={variants}
      initial="initial"
      animate="animate"
      exit="exit"
      onClick={action}
    >
      {icon && <span className="text-lg">{icon}</span>}
      {label}
    </motion.button>
  );
};

const Card: React.FC<CardProps> = ({
  title,
  description,
  image,
  actions,
  animation,
  className = ''
}) => {
  const variants = {
    initial: { opacity: 0, scale: 0.95 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.95 }
  };

  return (
    <motion.div
      className={`bg-[#2a2b36] rounded-lg overflow-hidden ${className}`}
      variants={variants}
      initial="initial"
      animate="animate"
      exit="exit"
    >
      {image && (
        <div className="h-48 overflow-hidden">
          <img src={image} alt={title} className="w-full h-full object-cover" />
        </div>
      )}
      <div className="p-4">
        <h3 className="text-lg font-medium text-white mb-2">{title}</h3>
        <p className="text-gray-400 mb-4">{description}</p>
        {actions && actions.length > 0 && (
          <div className="flex gap-2">
            {actions.map((action, index) => (
              <Button
                key={index}
                label={action.label}
                variant="secondary"
                action={action.action}
              />
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
};

const Modal: React.FC<ModalProps> = ({
  title,
  content,
  isOpen,
  onClose,
  animation,
  className = ''
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className={`bg-[#1a1b26] rounded-lg w-full max-w-2xl ${className}`}
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
          >
            <div className="p-4 border-b border-[#2a2b36] flex justify-between items-center">
              <h2 className="text-xl font-semibold text-white">{title}</h2>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-white transition-colors"
              >
                ×
              </button>
            </div>
            <div className="p-4">
              {content}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// Component registry
const components = {
  button: Button,
  card: Card,
  modal: Modal,
};

// Main registry component
interface ComponentRegistryProps {
  type: keyof typeof components;
  props: any;
}

export const ComponentRegistry: React.FC<ComponentRegistryProps> = ({ type, props }) => {
  const Component = components[type];
  if (!Component) {
    console.warn(`Component type "${type}" not found in registry`);
    return null;
  }
  return <Component {...props} />;
};

export type { ButtonProps, CardProps, ModalProps };
export { Button, Card, Modal };
export default ComponentRegistry; 