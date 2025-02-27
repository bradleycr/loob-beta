import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { Dropdown } from '../Dropdown';
import { renderWithProviders } from '../../test/setup';

describe('Dropdown', () => {
  const mockOptions = [
    { value: 'option1', label: 'Option 1' },
    { value: 'option2', label: 'Option 2' }
  ];
  
  const mockOnSelect = jest.fn();
  
  beforeEach(() => {
    jest.clearAllMocks();
  });
  
  it('renders without crashing', () => {
    renderWithProviders(
      <Dropdown 
        fieldId="test-dropdown"
        label="Test Dropdown"
        options={mockOptions}
        value="option1"
        onSelect={mockOnSelect}
      />
    );
    
    // Verify dropdown renders correctly
    expect(screen.getByLabelText('Test Dropdown')).toBeInTheDocument();
  });

  it('calls onSelect when an option is selected', () => {
    renderWithProviders(
      <Dropdown 
        fieldId="test-dropdown"
        label="Test Dropdown"
        options={mockOptions}
        value="option1"
        onSelect={mockOnSelect}
      />
    );
    
    // Get the select element
    const selectElement = screen.getByLabelText('Test Dropdown');
    
    // Change the selection
    fireEvent.change(selectElement, { target: { value: 'option2' } });
    
    // Verify onSelect was called with the correct value
    expect(mockOnSelect).toHaveBeenCalledWith('option2');
  });

  it('displays the correct selected option', () => {
    renderWithProviders(
      <Dropdown 
        fieldId="test-dropdown"
        label="Test Dropdown"
        options={mockOptions}
        value="option2"
        onSelect={mockOnSelect}
      />
    );
    
    // Get the select element
    const selectElement = screen.getByLabelText('Test Dropdown') as HTMLSelectElement;
    
    // Verify the correct option is selected
    expect(selectElement.value).toBe('option2');
  });

  // Add more test cases here based on component functionality
  // Example:
  // it('responds to user interaction', async () => {
  //   const user = userEvent.setup();
  //   renderWithProviders(<Dropdown />);
  //   const element = screen.getByRole('button');
  //   await user.click(element);
  //   expect(screen.getByText('Expected Text')).toBeInTheDocument();
  // });
});
