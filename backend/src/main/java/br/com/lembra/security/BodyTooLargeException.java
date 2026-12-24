package br.com.lembra.security;

/** The request body passed its limit (see BodySizeFilter). Becomes a 413 response. */
public class BodyTooLargeException extends RuntimeException {}
