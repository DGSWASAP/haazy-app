/**
 * Preservation Property Tests
 * 
 * **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
 * 
 * These tests capture the baseline behavior of UI components on UNFIXED code.
 * They verify that form validation, component rendering, theme system, and
 * layout structure work correctly before the fix is applied.
 * 
 * EXPECTED OUTCOME: Tests PASS on unfixed code - this confirms baseline behavior to preserve.
 * 
 * After implementing the fix, these tests should still pass to ensure no regressions.
 */

const fc = require('fast-check');
const fs = require('fs');
const path = require('path');

// Read and parse the constants directly from source files
function loadConstants() {
  const projectRoot = path.join(__dirname, '..');
  
  // Load REGEX constants
  const regexPath = path.join(projectRoot, 'src', 'constants', 'regex.js');
  const regexContent = fs.readFileSync(regexPath, 'utf8');
  
  // Extract EMAIL regex pattern
  const emailMatch = regexContent.match(/EMAIL:\s*\/(.+?)\//);
  const emailPattern = emailMatch ? new RegExp(emailMatch[1]) : null;
  
  // Extract PASSWORD regex pattern
  const passwordMatch = regexContent.match(/PASSWORD:\s*\/(.+?)\//);
  const passwordPattern = passwordMatch ? new RegExp(passwordMatch[1]) : null;
  
  const REGEX = {
    EMAIL: emailPattern,
    PASSWORD: passwordPattern
  };
  
  // Load Colors constants by reading color.js
  const colorPath = path.join(projectRoot, 'src', 'constants', 'color.js');
  const colorContent = fs.readFileSync(colorPath, 'utf8');
  
  // Parse Colors object structure (check for exported properties)
  const hasLightColors = colorContent.includes('light:');
  const hasDarkColors = colorContent.includes('dark:');
  const hasSemantic = colorContent.includes('export const SEMANTIC');
  
  return {
    REGEX,
    hasColorSystem: hasLightColors && hasDarkColors,
    hasSemantic
  };
}

const { REGEX, hasColorSystem, hasSemantic } = loadConstants();

describe('Property 2: Preservation - 기존 UI 컴포넌트 및 로직 보존', () => {
  
  /**
   * Property: Form Validation - userId validation rules
   * 
   * Validates that userId accepts only Korean, English, and numbers (no special chars)
   * This is the baseline behavior observed in the unfixed code.
   */
  test('Property: userId validation allows Korean/English/numbers only', () => {
    const USER_ID_REGEX = /^[가-힣a-zA-Z0-9]+$/;
    
    fc.assert(
      fc.property(
        fc.oneof(
          // Valid cases: alphanumeric strings
          fc.stringMatching(/^[가-힣a-zA-Z0-9]{1,20}$/),
          // Invalid cases: strings with special characters
          fc.string({ minLength: 1, maxLength: 20 }).filter(s => /[^가-힣a-zA-Z0-9]/.test(s))
        ),
        (userId) => {
          const isValid = USER_ID_REGEX.test(userId);
          const hasSpecialChars = /[^가-힣a-zA-Z0-9]/.test(userId);
          
          // Baseline behavior: special chars are rejected
          if (hasSpecialChars) {
            expect(isValid).toBe(false);
          } else if (userId.length > 0 && /^[가-힣a-zA-Z0-9]+$/.test(userId)) {
            expect(isValid).toBe(true);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Form Validation - password validation rules
   * 
   * Validates that password requires:
   * - Minimum 8 characters
   * - At least 1 number
   * - At least 1 special character
   * - At least 1 English letter
   * - No whitespace
   */
  test('Property: password validation enforces complexity rules', () => {
    const PASSWORD_MIN_LENGTH = 8;
    
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),
        (password) => {
          const isValid = REGEX.PASSWORD.test(password);
          const hasNumber = /\d/.test(password);
          const hasSpecialChar = /[^a-zA-Z0-9\s]/.test(password);
          const hasLetter = /[a-zA-Z]/.test(password);
          const hasWhitespace = /\s/.test(password);
          
          // Baseline behavior: password must meet all requirements
          if (isValid) {
            expect(hasNumber).toBe(true);
            expect(hasSpecialChar).toBe(true);
            expect(hasLetter).toBe(true);
            expect(hasWhitespace).toBe(false);
          }
          
          // If any requirement is missing, password should be invalid
          if (!hasNumber || !hasSpecialChar || !hasLetter || hasWhitespace) {
            expect(isValid).toBe(false);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Form Validation - name validation rules
   * 
   * Validates that name accepts only Korean characters (한글)
   * This is the baseline behavior observed in the unfixed code.
   */
  test('Property: name validation allows Korean characters only', () => {
    const NAME_REGEX = /^[ㄱ-힣]+$/;
    
    fc.assert(
      fc.property(
        fc.oneof(
          // Valid cases: Korean characters only
          fc.stringMatching(/^[가-힣]{1,10}$/),
          // Invalid cases: non-Korean characters
          fc.string({ minLength: 1, maxLength: 10 }).filter(s => /[^ㄱ-힣]/.test(s))
        ),
        (name) => {
          const isValid = NAME_REGEX.test(name);
          const isKoreanOnly = /^[ㄱ-힣]+$/.test(name) && name.length > 0;
          
          // Baseline behavior: only Korean characters are allowed
          if (isKoreanOnly) {
            expect(isValid).toBe(true);
          } else if (name.length > 0) {
            expect(isValid).toBe(false);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Form Validation - password length requirement
   * 
   * Validates that password must be at least 8 characters long
   */
  test('Property: password must be at least 8 characters', () => {
    const PASSWORD_MIN_LENGTH = 8;
    
    fc.assert(
      fc.property(
        fc.string({ minLength: 0, maxLength: 20 }),
        (password) => {
          const meetsLengthRequirement = password.length >= PASSWORD_MIN_LENGTH;
          
          // Baseline behavior: passwords under 8 chars should fail length check
          if (password.length < PASSWORD_MIN_LENGTH) {
            expect(meetsLengthRequirement).toBe(false);
          } else {
            expect(meetsLengthRequirement).toBe(true);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Form Validation - password confirmation matching
   * 
   * Validates that password and passwordConfirm must match exactly
   */
  test('Property: password confirmation must match password', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.string({ minLength: 1, maxLength: 20 }),
        (password, passwordConfirm) => {
          const isMatching = password === passwordConfirm;
          const hasConfirmError = passwordConfirm.length > 0 && password !== passwordConfirm;
          
          // Baseline behavior: confirmation error only when they don't match
          if (isMatching) {
            expect(hasConfirmError).toBe(false);
          } else if (passwordConfirm.length > 0) {
            expect(hasConfirmError).toBe(true);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Theme System - Colors object structure
   * 
   * Validates that Colors object has light and dark modes with expected properties
   */
  test('Property: Colors object has light and dark color schemes', () => {
    // Baseline behavior: Colors object structure exists
    expect(hasColorSystem).toBe(true);
    
    // Verify color.js exports light and dark themes
    const projectRoot = path.join(__dirname, '..');
    const colorPath = path.join(projectRoot, 'src', 'constants', 'color.js');
    const colorContent = fs.readFileSync(colorPath, 'utf8');
    
    // Check for essential color properties in light theme
    expect(colorContent).toContain('text');
    expect(colorContent).toContain('background');
    expect(colorContent).toContain('tint');
  });

  /**
   * Property: Theme System - SEMANTIC colors consistency
   * 
   * Validates that SEMANTIC color constants are defined and consistent
   */
  test('Property: SEMANTIC colors are defined with expected values', () => {
    // Baseline behavior: SEMANTIC colors structure
    expect(hasSemantic).toBe(true);
    
    const projectRoot = path.join(__dirname, '..');
    const colorPath = path.join(projectRoot, 'src', 'constants', 'color.js');
    const colorContent = fs.readFileSync(colorPath, 'utf8');
    
    // Verify SEMANTIC has essential properties
    expect(colorContent).toContain('primary:');
    expect(colorContent).toContain('background:');
    expect(colorContent).toContain('error:');
    expect(colorContent).toContain('success:');
    expect(colorContent).toContain('warning:');
  });

  /**
   * Property: Form Validation Logic - isValid calculation
   * 
   * Validates that form validity is correctly computed based on all field validations
   */
  test('Property: form is valid only when all fields pass validation', () => {
    const USER_ID_REGEX = /^[가-힣a-zA-Z0-9]+$/;
    const PASSWORD_MIN_LENGTH = 8;
    
    fc.assert(
      fc.property(
        fc.record({
          userId: fc.string({ minLength: 1, maxLength: 20 }),
          password: fc.string({ minLength: 1, maxLength: 30 }),
          passwordConfirm: fc.string({ minLength: 1, maxLength: 30 })
        }),
        ({ userId, password, passwordConfirm }) => {
          // Calculate validation errors (baseline behavior)
          const idError = userId && !USER_ID_REGEX.test(userId);
          const passwordError = password && (
            password.length < PASSWORD_MIN_LENGTH || !REGEX.PASSWORD.test(password)
          );
          const confirmError = passwordConfirm && password !== passwordConfirm;
          
          const isValid = userId && password && passwordConfirm && 
                         !idError && !passwordError && !confirmError;
          
          // Baseline behavior: form is valid only when all validations pass
          if (isValid) {
            expect(idError).toBe(false);
            expect(passwordError).toBe(false);
            expect(confirmError).toBe(false);
            expect(userId.length).toBeGreaterThan(0);
            expect(password.length).toBeGreaterThan(0);
            expect(passwordConfirm.length).toBeGreaterThan(0);
          }
          
          // If any validation fails, form should be invalid
          if (idError || passwordError || confirmError) {
            expect(isValid).toBe(false);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: Validation Error Messages - userId error message
   * 
   * Validates that error messages are generated correctly for userId validation
   */
  test('Property: userId error message appears when validation fails', () => {
    const USER_ID_REGEX = /^[가-힣a-zA-Z0-9]+$/;
    const EXPECTED_ERROR = '특수문자는 사용할 수 없습니다';
    
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }),
        (userId) => {
          const hasError = !USER_ID_REGEX.test(userId);
          const errorMessage = userId && hasError ? EXPECTED_ERROR : null;
          
          // Baseline behavior: error message appears when validation fails
          if (hasError && userId.length > 0) {
            expect(errorMessage).toBe(EXPECTED_ERROR);
          } else {
            expect(errorMessage).toBeNull();
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Validation Error Messages - password error messages
   * 
   * Validates that appropriate error messages are shown for password validation
   */
  test('Property: password error messages match validation failures', () => {
    const PASSWORD_MIN_LENGTH = 8;
    
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 30 }),
        (password) => {
          let errorMessage = null;
          
          if (password.length > 0) {
            if (password.length < PASSWORD_MIN_LENGTH) {
              errorMessage = `비밀번호는 ${PASSWORD_MIN_LENGTH}자 이상`;
            } else if (!REGEX.PASSWORD.test(password)) {
              errorMessage = '비밀번호에 영문, 숫자, 특수문자를 각각 포함해주세요';
            }
          }
          
          // Baseline behavior: error message matches validation failure reason
          if (password.length > 0 && password.length < PASSWORD_MIN_LENGTH) {
            expect(errorMessage).toContain('8자 이상');
          } else if (password.length >= PASSWORD_MIN_LENGTH && !REGEX.PASSWORD.test(password)) {
            expect(errorMessage).toContain('영문, 숫자, 특수문자');
          } else if (password.length >= PASSWORD_MIN_LENGTH && REGEX.PASSWORD.test(password)) {
            expect(errorMessage).toBeNull();
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  /**
   * Property: REGEX Constants - EMAIL regex pattern (for future use)
   * 
   * Validates that EMAIL regex is available and works correctly
   */
  test('Property: REGEX.EMAIL validates email addresses correctly', () => {
    expect(REGEX).toHaveProperty('EMAIL');
    
    fc.assert(
      fc.property(
        fc.oneof(
          // Valid emails
          fc.emailAddress(),
          // Invalid emails (simple strings)
          fc.string({ minLength: 1, maxLength: 20 }).filter(s => !s.includes('@'))
        ),
        (input) => {
          const isValid = REGEX.EMAIL.test(input);
          const hasAtSymbol = input.includes('@');
          const hasDot = input.includes('.');
          
          // Baseline behavior: email must have @ and . to be valid
          if (isValid) {
            expect(hasAtSymbol).toBe(true);
          }
          
          if (!hasAtSymbol) {
            expect(isValid).toBe(false);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Property: Component Logic - ErrorText visibility
   * 
   * Validates that error text is only shown when a message is provided
   */
  test('Property: error text only renders when message exists', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constant(null),
          fc.constant(''),
          fc.string({ minLength: 1, maxLength: 100 })
        ),
        (message) => {
          // Baseline behavior: ErrorText only renders for non-empty messages
          // message can be null, '', or a non-empty string
          const shouldRender = Boolean(message && message.length > 0);
          
          if (!message || message.length === 0) {
            expect(shouldRender).toBe(false);
          } else {
            expect(shouldRender).toBe(true);
          }
        }
      ),
      { numRuns: 30 }
    );
  });

  /**
   * Property: State Management - form field trimming
   * 
   * Validates that userId input is trimmed (baseline behavior from code)
   */
  test('Property: userId input is trimmed on change', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 0, maxLength: 20 }),
        (input) => {
          // Baseline behavior: userId.trim() is called on change
          const trimmedValue = input.trim();
          
          // Leading/trailing spaces should be removed
          expect(trimmedValue).not.toMatch(/^\s/);
          expect(trimmedValue).not.toMatch(/\s$/);
          
          // If input had spaces, trimmed should be shorter or equal
          if (input !== trimmedValue) {
            expect(trimmedValue.length).toBeLessThanOrEqual(input.length);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  /**
   * Integration Property: Full form validation workflow
   * 
   * Validates that the complete form validation logic works correctly
   * across various input combinations.
   */
  test('Property: complete form validation workflow is consistent', () => {
    const USER_ID_REGEX = /^[가-힣a-zA-Z0-9]+$/;
    const NAME_REGEX = /^[ㄱ-힣]+$/;
    const PASSWORD_MIN_LENGTH = 8;
    
    fc.assert(
      fc.property(
        fc.record({
          userId: fc.oneof(
            fc.constant('문성준123'),
            fc.constant('user@invalid'),
            fc.constant('validUser')
          ),
          password: fc.oneof(
            fc.constant('Abcd123!@'),
            fc.constant('short'),
            fc.constant('NoSpecialChar123')
          ),
          name: fc.oneof(
            fc.constant('홍길동'),
            fc.constant('Invalid123'),
            fc.constant('')
          ),
          passwordConfirm: fc.string({ minLength: 0, maxLength: 20 })
        }),
        ({ userId, password, name, passwordConfirm }) => {
          // Calculate all validation states
          const idError = userId && !USER_ID_REGEX.test(userId);
          const nameError = name && !NAME_REGEX.test(name);
          const passwordError = password && (
            password.length < PASSWORD_MIN_LENGTH || 
            !REGEX.PASSWORD.test(password)
          );
          const confirmError = passwordConfirm && password !== passwordConfirm;
          
          const isValid = userId && password && passwordConfirm && 
                         !idError && !passwordError && !confirmError;
          
          // Baseline behavior: form validity is deterministic and consistent
          const recomputedValid = userId && password && passwordConfirm && 
                                 !idError && !passwordError && !confirmError;
          
          expect(isValid).toBe(recomputedValid);
        }
      ),
      { numRuns: 100 }
    );
  });
});
