import fs from 'fs';
import path from 'path';
import { promisify } from 'util';

const writeFile = promisify(fs.writeFile);
const readFile = promisify(fs.readFile);
const mkdir = promisify(fs.mkdir);

interface ComponentInfo {
  name: string;
  path: string;
  isTypeScript: boolean;
}

const generateTestTemplate = (componentName: string, componentPath: string): string => {
  const relativePath = path.relative(path.dirname(componentPath.replace(/\.(tsx|jsx?)$/, '.test.tsx')), componentPath)
    .replace(/\.(tsx|jsx?)$/, '');
  
  return `import { screen } from '@testing-library/react';
import { renderWithProviders } from '../test/setup';
import { ${componentName} } from '${relativePath.startsWith('.') ? relativePath : './' + relativePath}';

describe('${componentName}', () => {
  const mockProps = {
    // Add common props here based on component needs
  };

  beforeEach(() => {
    // Reset mocks and setup test environment
    jest.clearAllMocks();
  });

  it('renders without crashing', () => {
    const initialState = {
      currentView: 'chat',
      messages: [],
      setMessages: jest.fn(),
      addMessage: jest.fn(),
      clearMessages: jest.fn(),
      isProcessing: false,
      setIsProcessing: jest.fn(),
    };

    renderWithProviders(<${componentName} {...mockProps} />, initialState);
    expect(screen.getByTestId('${componentName.toLowerCase()}')).toBeInTheDocument();
  });

  // Add component-specific test cases here
  // Example:
  // it('handles user interactions correctly', async () => {
  //   const user = userEvent.setup();
  //   renderWithProviders(<${componentName} {...mockProps} />);
  //   const button = screen.getByRole('button', { name: /submit/i });
  //   await user.click(button);
  //   expect(screen.getByText(/success/i)).toBeInTheDocument();
  // });

  // Add accessibility tests
  it('meets accessibility requirements', () => {
    renderWithProviders(<${componentName} {...mockProps} />);
    const element = screen.getByTestId('${componentName.toLowerCase()}');
    expect(element).toHaveAttribute('role');
  });
});
`;
};

const findComponents = (dir: string): ComponentInfo[] => {
  const files = fs.readdirSync(dir);
  const components: ComponentInfo[] = [];

  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      components.push(...findComponents(fullPath));
    } else if (/\.(tsx|jsx?)$/.test(file) && !file.includes('.test.') && !file.includes('.spec.')) {
      // Skip utility files and type definitions
      if (
        file.includes('Context') ||
        file.includes('.d.ts') ||
        file.includes('types.ts') ||
        file.includes('utils.ts') ||
        file.includes('constants.ts')
      ) continue;

      const name = path.basename(file, path.extname(file));
      components.push({
        name,
        path: fullPath,
        isTypeScript: file.endsWith('.tsx'),
      });
    }
  }

  return components;
};

const generateTestFile = async (component: ComponentInfo): Promise<void> => {
  const testPath = component.path.replace(/\.(tsx|jsx?)$/, '.test.tsx');
  
  // Skip if test file already exists
  if (fs.existsSync(testPath)) {
    console.log(`Test file already exists for ${component.name}`);
    return;
  }

  try {
    // Create test directory if it doesn't exist
    await mkdir(path.dirname(testPath), { recursive: true });

    // Generate and write test file
    const testContent = generateTestTemplate(component.name, component.path);
    await writeFile(testPath, testContent);
    console.log(`Generated test file for ${component.name}`);
  } catch (error) {
    console.error(`Error generating test for ${component.name}:`, error);
  }
};

const main = async () => {
  const componentsDir = path.join(process.cwd(), 'components');
  const components = findComponents(componentsDir);

  console.log(`Found ${components.length} components`);
  console.log('Generating test files...');

  for (const component of components) {
    await generateTestFile(component);
  }

  console.log('Test generation complete!');
};

main().catch(console.error); 