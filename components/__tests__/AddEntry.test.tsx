'use client';

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AddEntry } from '../AddEntry';
import { GlobalStateProvider, useGlobalState } from '../GlobalStateContext';
import * as supabaseModule from '../../lib/supabase/client';
import '@testing-library/jest-dom';

// Mock the GlobalStateContext
jest.mock('../GlobalStateContext', () => {
  const originalModule = jest.requireActual('../GlobalStateContext');
  
  return {
    ...originalModule,
    useGlobalState: jest.fn(() => ({
      userId: 'test-user-id',
      pseudonym: 'TestUser',
      email: 'test@example.com',
      phone: '123456789',
      isAnonymous: false,
      connectedLoobricates: [
        { id: 'loobricate-1', name: 'Test Loobricate 1' },
        { id: 'loobricate-2', name: 'Test Loobricate 2' }
      ],
      setUserStateData: jest.fn(),
      isInitialized: true,
      isLoading: false
    })),
    GlobalStateProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
  };
});

// Mock the fetch function
global.fetch = jest.fn();

// Mock the supabase client
jest.mock('../../lib/supabase/client', () => ({
  supabase: {
    storage: {
      from: jest.fn().mockReturnValue({
        upload: jest.fn().mockResolvedValue({ data: { path: 'test-path' }, error: null }),
        getPublicUrl: jest.fn().mockReturnValue({ data: { publicUrl: 'https://test-url.com/image.jpg' } })
      })
    },
    auth: {
      getUser: jest.fn().mockResolvedValue({ 
        data: { 
          user: { 
            id: 'test-user-id',
            user_metadata: {
              pseudonym: 'TestUser',
              email: 'test@example.com',
              phone: '123456789'
            }
          } 
        }, 
        error: null 
      })
    }
  },
  uploadImage: jest.fn().mockResolvedValue('https://test-url.com/image.jpg')
}));

// Mock the useAddressAutocomplete hook
jest.mock('../../hooks/useAddressAutocomplete', () => ({
  useAddressAutocomplete: ({ onSelect }: any) => {
    // Call onSelect with a mock address to simulate selection.
    // Keep the callback in a ref and only fire once on mount: consumers pass an
    // inline closure, so depending on `onSelect` would re-fire every render and
    // cause an infinite update loop (Maximum update depth exceeded).
    const onSelectRef = React.useRef(onSelect);
    onSelectRef.current = onSelect;
    React.useEffect(() => {
      if (onSelectRef.current) {
        onSelectRef.current({
          formatted: 'Test Address, City, Country',
          lat: 52.5200,
          lon: 13.4050
        });
      }
    }, []);

    return {
      inputValue: 'Test Address, City, Country',
      suggestions: [
        { display_name: 'Test Address 1, City, Country', lat: 52.5200, lon: 13.4050 },
        { display_name: 'Test Address 2, City, Country', lat: 52.5300, lon: 13.4150 }
      ],
      loading: false,
      error: null,
      containerRef: { current: null },
      handleInputChange: jest.fn(),
      handleSelectSuggestion: jest.fn()
    };
  }
}));

describe('AddEntry Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({ _id: 'test-entry-id' })
    });
  });

  const renderComponent = () => {
    return render(<AddEntry />);
  };

  const uploadTestPhoto = async (container: HTMLElement) => {
    const photoInput = container.querySelector('#photo-upload') as HTMLInputElement;
    expect(photoInput).toBeInTheDocument();
    const file = new File(['test'], 'test.png', { type: 'image/png' });
    Object.defineProperty(photoInput, 'files', {
      value: [file],
      configurable: true
    });
    await act(async () => {
      fireEvent.change(photoInput);
    });
    await waitFor(() => {
      expect(container.querySelector('.photo-item img')).toBeInTheDocument();
    });
  };

  test('renders the component with entry type sections', () => {
    const { container } = renderComponent();
    
    // Check for section titles
    expect(container.querySelector('.section-title')).toBeInTheDocument();
    expect(container.querySelector('.loobricate-section')).toBeInTheDocument();
    expect(container.querySelector('.loobrary-section')).toBeInTheDocument();
  });

  test('opens on the type picker instead of a blank venue form', () => {
    const { container } = renderComponent();

    expect(container.querySelector('.subtitle')).toBeNull();
    expect(container.querySelector('.form-container')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull();

    expect(screen.getByRole('button', { name: 'Space' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Skill' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gear' })).toBeInTheDocument();
  });

  test('shows a create-a-loobricate hint when the user has no communities', () => {
    const mocked = useGlobalState as jest.Mock;
    const original = mocked.getMockImplementation();
    mocked.mockImplementation(() => ({
      userId: 'test-user-id',
      pseudonym: 'TestUser',
      email: 'test@example.com',
      phone: '123456789',
      isAnonymous: false,
      connectedLoobricates: [],
      setUserStateData: jest.fn(),
      isInitialized: true,
      isLoading: false,
    }));

    try {
      renderComponent();
      fireEvent.click(screen.getByRole('button', { name: 'Space' }));

      expect(screen.getByText('No Loobricate to add this to yet')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Create a Loobricate' })).toBeInTheDocument();
    } finally {
      if (original) mocked.mockImplementation(original);
    }
  });

  test('allows selecting venue entry type', async () => {
    const { container } = renderComponent();
    
    // Find the venue icon (first icon in the loobrary section)
    const venueIcon = container.querySelector('.loobrary-section .icon');
    expect(venueIcon).toBeInTheDocument();
    
    if (venueIcon) {
      fireEvent.click(venueIcon);
    }
    
    // Check if the subtitle changes to "Add Venue"
    await waitFor(() => {
      const subtitle = container.querySelector('.subtitle');
      expect(subtitle).toBeInTheDocument();
      expect(subtitle?.textContent).toBe('Add Space');
    });
    
    // Check if the form container is displayed
    const formContainer = container.querySelector('.form-container');
    expect(formContainer).toBeInTheDocument();
    
    // Check if the loobricate select is displayed
    const loobricateSelect = container.querySelector('select[name="loobricateId"]');
    expect(loobricateSelect).toBeInTheDocument();
  });

  test('validates form fields before submission', async () => {
    const { container } = renderComponent();
    
    // Find the venue icon (first icon in the loobrary section)
    const venueIcon = container.querySelector('.loobrary-section .icon');
    if (venueIcon) {
      fireEvent.click(venueIcon);
    }
    
    // Find the submit button
    await waitFor(() => {
      const submitButton = Array.from(container.querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === 'Submit'
      ) as HTMLButtonElement | undefined;
      expect(submitButton).toBeInTheDocument();
      
      // Try to submit without filling required fields
      if (submitButton) {
        fireEvent.click(submitButton);
      }
    });
    
    // Check for validation errors
    await waitFor(() => {
      expect(container.querySelector('.error-summary')).toBeInTheDocument();
      const errorFields = container.querySelectorAll('.form-input.error');
      expect(errorFields.length).toBeGreaterThan(0);
    });
  });

  test('submits the form successfully when all fields are filled', async () => {
    const { container } = renderComponent();
    
    // Find the venue icon (first icon in the loobrary section)
    const venueIcon = container.querySelector('.loobrary-section .icon');
    if (venueIcon) {
      fireEvent.click(venueIcon);
    }
    
    // Wait for the form to appear
    await waitFor(() => {
      const loobricateSelect = container.querySelector('select[name="loobricateId"]');
      expect(loobricateSelect).toBeInTheDocument();
      
      // Fill in the form
      if (loobricateSelect) {
        fireEvent.change(loobricateSelect, { target: { value: 'loobricate-1' } });
      }
      
      // Add more form fields as they appear
      const titleInput = container.querySelector('input[name="title"]');
      if (titleInput) {
        fireEvent.change(titleInput, { target: { value: 'Test Venue' } });
      }
      
      const descriptionInput = container.querySelector('textarea[name="description"]');
      if (descriptionInput) {
        fireEvent.change(descriptionInput, { target: { value: 'Test Description' } });
      }
    });

    await uploadTestPhoto(container);
    
    // Find and click the submit button
    const submitButton = Array.from(container.querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === 'Submit'
      ) as HTMLButtonElement | undefined;
    expect(submitButton).toBeInTheDocument();
    
    if (submitButton) {
      await act(async () => {
        fireEvent.click(submitButton);
      });
    }
    
    // Check if fetch was called
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/entries', expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: expect.any(String)
      }));
    });
  });

  test('handles API error during submission', async () => {
    // Mock fetch to return an error
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      json: jest.fn().mockResolvedValue({ error: 'Failed to create entry' })
    });
    
    const { container } = renderComponent();
    
    // Find the venue icon (first icon in the loobrary section)
    const venueIcon = container.querySelector('.loobrary-section .icon');
    if (venueIcon) {
      fireEvent.click(venueIcon);
    }
    
    // Wait for the form to appear
    await waitFor(() => {
      const loobricateSelect = container.querySelector('select[name="loobricateId"]');
      expect(loobricateSelect).toBeInTheDocument();
      
      // Fill in the form
      if (loobricateSelect) {
        fireEvent.change(loobricateSelect, { target: { value: 'loobricate-1' } });
      }
      const titleInput = container.querySelector('input[name="title"]');
      if (titleInput) {
        fireEvent.change(titleInput, { target: { value: 'Test Venue' } });
      }
      const descriptionInput = container.querySelector('textarea[name="description"]');
      if (descriptionInput) {
        fireEvent.change(descriptionInput, { target: { value: 'Test Description' } });
      }
    });

    await uploadTestPhoto(container);
    
    // Find and click the submit button
    const submitButton = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Submit'
    ) as HTMLButtonElement | undefined;

    if (submitButton) {
      await act(async () => {
        fireEvent.click(submitButton);
      });
    }
    
    // Check if fetch was called
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled();
    });
  });

  describe('carried in from a place page ("Put something on the shelf")', () => {
    const carried = { initialLoobricateId: 'place-carried', initialLoobricateName: 'Koma back room' };

    test('names the carried place on screen and preselects it', async () => {
      const { container } = render(<AddEntry {...carried} />);

      expect(container.querySelector('.add-entry-place-bar')?.textContent).toContain('Koma back room');

      fireEvent.click(screen.getByRole('button', { name: 'Gear' }));
      await waitFor(() => {
        const select = container.querySelector('select[name="loobricateId"]') as HTMLSelectElement;
        expect(select).toBeInTheDocument();
        expect(select.value).toBe('place-carried');
        expect(Array.from(select.options).some(
          (o) => o.value === 'place-carried' && o.textContent === 'Koma back room',
        )).toBe(true);
      });
    });

    test('does not offer "Create a Loobricate" while a place is carried', () => {
      const { container } = render(<AddEntry {...carried} />);
      expect(container.querySelector('.entry-type-card.loobricate-section')?.className).toContain('is-carried');
    });

    test('"Change place" drops the carried place', async () => {
      const { container } = render(<AddEntry {...carried} />);
      fireEvent.click(screen.getByRole('button', { name: 'Change place' }));
      expect(container.querySelector('.add-entry-place-bar')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Gear' }));
      await waitFor(() => {
        const select = container.querySelector('select[name="loobricateId"]') as HTMLSelectElement;
        expect(select.value).toBe('');
      });
    });

    test('after submitting, goes back to that place page', async () => {
      const opened: any[] = [];
      const listener = (event: Event) => opened.push((event as CustomEvent).detail);
      window.addEventListener('loob:open-link', listener);
      try {
        const { container } = render(<AddEntry {...carried} />);
        fireEvent.click(screen.getByRole('button', { name: 'Gear' }));
        await waitFor(() => {
          expect(container.querySelector('select[name="loobricateId"]')).toBeInTheDocument();
        });

        fireEvent.change(container.querySelector('input[name="title"]')!, { target: { value: 'Bike pump' } });
        fireEvent.change(container.querySelector('textarea[name="description"]')!, { target: { value: 'Floor pump' } });

        const submit = Array.from(container.querySelectorAll('button')).find(
          (b) => b.textContent?.trim() === 'Submit',
        ) as HTMLButtonElement | undefined;
        expect(submit).toBeInTheDocument();
        await act(async () => {
          fireEvent.click(submit!);
        });

        await waitFor(() => {
          expect(opened).toContainEqual({ kind: 'loobricate', id: 'place-carried' });
        });
      } finally {
        window.removeEventListener('loob:open-link', listener);
      }
    });
  });

  test('handles photo upload when available', async () => {
    const { container } = renderComponent();
    
    // Find the venue icon (first icon in the loobrary section)
    const venueIcon = container.querySelector('.loobrary-section .icon');
    if (venueIcon) {
      fireEvent.click(venueIcon);
    }
    
    // Wait for the form to appear and check for photo upload
    await waitFor(() => {
      const photoUpload = container.querySelector('input[type="file"]');
      
      // If photo upload is available, test it
      if (photoUpload) {
        const file = new File(['test'], 'test.png', { type: 'image/png' });
        
        act(() => {
          userEvent.upload(photoUpload, file);
        });
        
        // Check if the uploadImage function was called
        expect(supabaseModule.uploadImage).toHaveBeenCalled();
      } else {
        // Skip this test if photo upload is not available
        console.log('Photo upload not available in this form');
      }
    });
  });
});
