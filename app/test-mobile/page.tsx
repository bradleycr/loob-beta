"use client";

import React from 'react';

export default function TestMobilePage() {
  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-4">Mobile Layout Test Page</h1>
      
      <p className="mb-4">
        This page is for testing the mobile layout. You should see:
      </p>
      
      <ul className="list-disc pl-5 mb-6">
        <li>Header at the bottom of the screen on mobile devices</li>
        <li>No footer on mobile devices</li>
        <li>Header at the top and footer at the bottom on desktop</li>
      </ul>
      
      <div className="mb-6">
        <h2 className="text-xl font-bold mb-2">Instructions:</h2>
        <ol className="list-decimal pl-5">
          <li>Use the "Test Mobile View" button in the top right to toggle between desktop and mobile views</li>
          <li>Or resize your browser window to be less than 768px wide</li>
          <li>Or use your browser's device emulation tools</li>
        </ol>
      </div>
      
      {/* Spacer to ensure we can scroll and see the bottom nav */}
      <div className="h-screen flex items-center justify-center bg-gray-800 rounded-lg mb-4">
        <p>Scroll down to see more content</p>
      </div>
      
      <div className="h-screen flex items-center justify-center bg-gray-700 rounded-lg mb-4">
        <p>This content ensures you can scroll and test the fixed positioning</p>
      </div>
      
      <div className="h-screen flex items-center justify-center bg-gray-800 rounded-lg mb-4">
        <p>Bottom of the page</p>
      </div>
    </div>
  );
} 