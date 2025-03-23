import React from 'react';

interface WispSettings {
  // Bloom Effect
  enableBloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;

  // Color Settings
  volumeColor: string;
  surfaceColor: string;
  backgroundColor: string;

  // Granular Controls
  flowFieldInfluence: number;
  flowFieldStrength: number;
  flowFieldFrequency: number;
  particleSpeed: number;
  particleSize: number;

  // Aesthetics
  targetLerpThreshold: number;
  zeroPointPrecision: number;
  rotationSpeed: number;
}

interface Props {
  settings: WispSettings;
  onSettingsChange: (settings: WispSettings) => void;
  onSave: () => void;
  onClose: () => void;
}

export const SimeticWispControls: React.FC<Props> = ({
  settings,
  onSettingsChange,
  onSave,
  onClose
}) => {
  // Handler for any input change
  const handleInputChange = (
    field: keyof WispSettings,
    value: string | number | boolean
  ) => {
    onSettingsChange({
      ...settings,
      [field]: value
    });
  };

  // Create slider component for reuse
  const Slider = ({ 
    label, 
    name, 
    value, 
    min, 
    max, 
    step = 0.01 
  }: { 
    label: string;
    name: keyof WispSettings;
    value: number;
    min: number;
    max: number;
    step?: number;
  }) => (
    <div className="mb-3">
      <div className="flex justify-between mb-1">
        <label htmlFor={`slider-${name}`} className="text-sm font-medium text-gray-300">{label}</label>
        <span className="text-sm text-gray-400">{value.toFixed(2)}</span>
      </div>
      <input
        id={`slider-${name}`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => handleInputChange(name, parseFloat(e.target.value))}
        className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
        aria-label={label}
      />
    </div>
  );

  // Create color picker component for reuse
  const ColorPicker = ({ 
    label, 
    name, 
    value 
  }: { 
    label: string;
    name: keyof WispSettings;
    value: string;
  }) => (
    <div className="mb-3">
      <div className="flex justify-between mb-1">
        <label htmlFor={`color-${name}`} className="text-sm font-medium text-gray-300">{label}</label>
        <div className="flex items-center space-x-2">
          <div 
            className="w-4 h-4 rounded-full border border-gray-600" 
            style={{ backgroundColor: value }}
            role="presentation"
          />
          <span className="text-sm text-gray-400">{value}</span>
        </div>
      </div>
      <input
        id={`color-${name}`}
        type="color"
        value={value}
        onChange={(e) => handleInputChange(name, e.target.value)}
        className="w-full h-8 bg-gray-700 rounded-lg cursor-pointer"
        aria-label={label}
      />
    </div>
  );

  // Create checkbox component for reuse
  const Checkbox = ({ 
    label, 
    name, 
    checked 
  }: { 
    label: string;
    name: keyof WispSettings;
    checked: boolean;
  }) => (
    <div className="mb-3 flex items-center">
      <input
        id={`checkbox-${name}`}
        type="checkbox"
        checked={checked}
        onChange={(e) => handleInputChange(name, e.target.checked)}
        className="w-4 h-4 mr-2 text-blue-600 bg-gray-700 border-gray-600 rounded focus:ring-blue-500"
        aria-label={label}
      />
      <label htmlFor={`checkbox-${name}`} className="text-sm font-medium text-gray-300">{label}</label>
    </div>
  );

  // Create section component for organization
  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div className="mb-6">
      <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-3 border-b border-gray-700 pb-1">{title}</h3>
      <div className="pl-2">{children}</div>
    </div>
  );

  return (
    <div className="bg-[#1a1b26] border border-gray-800 rounded-lg p-4 w-full max-w-xs max-h-[80vh] overflow-y-auto text-white">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold">Wisp Controls</h2>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-white text-xl"
          aria-label="Close controls"
        >
          ×
        </button>
      </div>

      <Section title="Bloom Effect">
        <Checkbox label="Enable Bloom" name="enableBloom" checked={settings.enableBloom} />
        <Slider label="Bloom Strength" name="bloomStrength" value={settings.bloomStrength} min={0} max={3} />
        <Slider label="Bloom Radius" name="bloomRadius" value={settings.bloomRadius} min={0} max={2} />
        <Slider label="Bloom Threshold" name="bloomThreshold" value={settings.bloomThreshold} min={0} max={1} />
      </Section>

      <Section title="Color Settings">
        <ColorPicker label="Core Color" name="volumeColor" value={settings.volumeColor} />
        <ColorPicker label="Surface Color" name="surfaceColor" value={settings.surfaceColor} />
        <ColorPicker label="Background" name="backgroundColor" value={settings.backgroundColor} />
      </Section>

      <Section title="Granular Controls">
        <Slider label="Field Influence" name="flowFieldInfluence" value={settings.flowFieldInfluence} min={0} max={1} />
        <Slider label="Field Strength" name="flowFieldStrength" value={settings.flowFieldStrength} min={0} max={5} />
        <Slider label="Field Frequency" name="flowFieldFrequency" value={settings.flowFieldFrequency} min={0} max={2} />
        <Slider label="Speed" name="particleSpeed" value={settings.particleSpeed} min={0} max={2} />
        <Slider label="Size" name="particleSize" value={settings.particleSize} min={0.5} max={5} />
      </Section>

      <Section title="Aesthetics">
        <Slider label="Color Blend" name="targetLerpThreshold" value={settings.targetLerpThreshold} min={0} max={1} />
        <Slider label="Wave Precision" name="zeroPointPrecision" value={settings.zeroPointPrecision} min={0.001} max={0.1} step={0.001} />
        <Slider label="Rotation" name="rotationSpeed" value={settings.rotationSpeed} min={0} max={1} />
      </Section>

      <div className="flex justify-end space-x-2 mt-4">
        <button
          onClick={onSave}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
        >
          Save
        </button>
      </div>
    </div>
  );
}; 