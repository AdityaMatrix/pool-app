import { Request, Response, NextFunction } from "express";
import { validationResult, ValidationChain } from "express-validator";
import { ValidationError } from "./errorHandler";

// Middleware to check validation results
export const validateRequest = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const errorFields = errors
      .array()
      .reduce((acc: Record<string, string>, error) => {
        const field = error.type === "field" ? error.path : "general";
        acc[field] = error.msg;
        return acc;
      }, {});

    const firstError = errors.array()[0];
    throw new ValidationError(firstError.msg, errorFields);
  }

  next();
};

// Wrapper to run validation chains
export const validate = (validations: ValidationChain[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Run all validations
    await Promise.all(validations.map((validation) => validation.run(req)));

    // Check for validation errors
    validateRequest(req, res, next);
  };
};

export default validateRequest;
